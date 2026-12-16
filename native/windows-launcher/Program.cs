// ---------------------------------------------------------------------------
//  Supermarché VR — lanceur/metteur à jour Windows (PC VR natif, OpenXR).
//
//  Au démarrage :
//    1. lit version.json (GitHub Pages) ;
//    2. si une version native plus récente est publiée (avec un asset
//       Windows), télécharge le zip, vérifie son SHA-256, l'extrait dans
//       %LOCALAPPDATA%\SupermarcheVR\versions\<version> et bascule le
//       pointeur current.txt (les anciennes versions sont conservées) ;
//    3. en cas d'échec (hors-ligne, hash invalide, etc.) lance la dernière
//       version installée : jamais de blocage, rollback naturel ;
//    4. démarre SupermarcheVR.exe.
// ---------------------------------------------------------------------------
using System.IO.Compression;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace SupermarcheVR.Launcher;

internal sealed class RemoteAsset
{
    public string Version = "";
    public string Url = "";
    public string Sha256 = "";
    public long Size;
}

internal static class Program
{
    private const string DefaultManifestUrl = "https://ixarx-nice.github.io/supermarkevr/version.json";
    private const string ExeName = "SupermarcheVR.exe";
    private static readonly UTF8Encoding Utf8NoBom = new UTF8Encoding(false);

    private static string BaseDir =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "SupermarcheVR");

    private static string VersionsDir => Path.Combine(BaseDir, "versions");
    private static string CurrentFile => Path.Combine(BaseDir, "current.txt");
    private static string LogFile => Path.Combine(BaseDir, "launcher.log");

    private static async Task<int> Main(string[] args)
    {
        try
        {
            Directory.CreateDirectory(VersionsDir);
            string manualVersion = args != null && args.Length > 0 ? args[0] : null;
            string manifestUrl = Environment.GetEnvironmentVariable("SUPERMARCHEVR_VERSION_URL");
            if (string.IsNullOrWhiteSpace(manifestUrl)) manifestUrl = DefaultManifestUrl;
            Log("Démarrage du lanceur. Manifeste : " + manifestUrl);

            string installed = ReadCurrentVersion();
            if (!string.IsNullOrEmpty(manualVersion))
            {
                installed = manualVersion;
            }

            RemoteAsset remote = null;
            try
            {
                remote = await FetchRemoteAsync(manifestUrl);
            }
            catch (Exception e)
            {
                Log("Vérification de version impossible : " + e.Message);
            }

            if (remote != null && !string.IsNullOrEmpty(remote.Url) && IsNewer(remote.Version, installed))
            {
                try
                {
                    Log("Mise à jour disponible : " + (installed ?? "aucune") + " -> " + remote.Version);
                    string newExe = await InstallAsync(remote);
                    File.WriteAllText(CurrentFile, remote.Version, Utf8NoBom);
                    Log("Mise à jour installée : " + newExe);
                    return Launch(newExe);
                }
                catch (Exception e)
                {
                    Log("Échec de la mise à jour, lancement de la version locale : " + e.Message);
                }
            }
            else if (remote != null)
            {
                Log(remote.Version == installed
                    ? "À jour : v" + installed
                    : "Aucun nouvel asset Windows exploitable (version distante : " + remote.Version + ").");
            }

            string localExe = FindLocalExe(installed);
            if (localExe != null)
            {
                return Launch(localExe);
            }

            Console.Error.WriteLine(
                "Aucune version locale de Supermarché VR n'est installée et la mise à jour n'a pas pu être téléchargée.\n" +
                "Vérifiez la connexion Internet puis relancez " + AppDomain.CurrentDomain.FriendlyName + ".");
            return 1;
        }
        catch (Exception e)
        {
            Log("Erreur fatale : " + e);
            Console.Error.WriteLine("Erreur du lanceur : " + e.Message);
            return 1;
        }
    }

    private static async Task<RemoteAsset> FetchRemoteAsync(string manifestUrl)
    {
        using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(8) };
        string url = manifestUrl + (manifestUrl.Contains('?') ? "&" : "?") + "t=" + DateTime.UtcNow.Ticks;
        string json = await http.GetStringAsync(url);
        using var doc = JsonDocument.Parse(json);
        if (!doc.RootElement.TryGetProperty("native", out var nativeEl))
            throw new InvalidOperationException("Champ 'native' absent de version.json.");
        var asset = new RemoteAsset();
        if (nativeEl.TryGetProperty("version", out var vEl)) asset.Version = vEl.GetString() ?? "";
        if (string.IsNullOrWhiteSpace(asset.Version))
            throw new InvalidOperationException("Version native absente de version.json.");
        if (nativeEl.TryGetProperty("assets", out var assetsEl) &&
            assetsEl.TryGetProperty("windows", out var winEl) &&
            winEl.ValueKind == JsonValueKind.Object)
        {
            if (winEl.TryGetProperty("url", out var uEl)) asset.Url = uEl.GetString() ?? "";
            if (winEl.TryGetProperty("sha256", out var hEl)) asset.Sha256 = hEl.GetString() ?? "";
            if (winEl.TryGetProperty("size", out var sEl) && sEl.TryGetInt64(out long size)) asset.Size = size;
        }
        return asset;
    }

    private static async Task<string> InstallAsync(RemoteAsset remote)
    {
        string safeVersion = SanitizeVersion(remote.Version);
        string targetDir = Path.Combine(VersionsDir, safeVersion);
        string existing = FindGameExe(targetDir);
        if (existing != null)
        {
            Log("Version " + remote.Version + " déjà présente localement.");
            return existing;
        }

        string stagingDir = Path.Combine(VersionsDir, ".staging-" + Guid.NewGuid().ToString("N"));
        string zipPath = Path.Combine(Path.GetTempPath(), "supermarchevr-" + safeVersion + "-" + Guid.NewGuid().ToString("N") + ".zip");

        try
        {
            using (var http = new HttpClient { Timeout = TimeSpan.FromMinutes(10) })
            using (var response = await http.GetAsync(remote.Url, HttpCompletionOption.ResponseHeadersRead))
            {
                response.EnsureSuccessStatusCode();
                await using var input = await response.Content.ReadAsStreamAsync();
                await using var output = File.Create(zipPath);
                await input.CopyToAsync(output);
            }

            if (!string.IsNullOrWhiteSpace(remote.Sha256))
            {
                string actual = ComputeSha256(zipPath);
                if (!string.Equals(actual, remote.Sha256.Trim(), StringComparison.OrdinalIgnoreCase))
                    throw new InvalidDataException("SHA-256 invalide (attendu " + remote.Sha256 + ", obtenu " + actual + ").");
            }

            Directory.CreateDirectory(stagingDir);
            ZipFile.ExtractToDirectory(zipPath, stagingDir, true);
            if (FindGameExe(stagingDir) == null)
                throw new InvalidDataException("L'archive ne contient pas " + ExeName + ".");

            if (Directory.Exists(targetDir)) Directory.Delete(targetDir, true);
            Directory.Move(stagingDir, targetDir);
            string exe = FindGameExe(targetDir);
            if (exe == null) throw new InvalidDataException("Exécutable introuvable après extraction.");
            WriteInstalledMarker(targetDir, remote.Version);
            return exe;
        }
        finally
        {
            TryDeleteFile(zipPath);
            TryDeleteDirectory(stagingDir);
        }
    }

    private static void WriteInstalledMarker(string targetDir, string version)
    {
        File.WriteAllText(Path.Combine(targetDir, "installed-version.txt"), version, Utf8NoBom);
    }

    private static string SanitizeVersion(string version)
    {
        var sb = new StringBuilder();
        foreach (char c in version)
        {
            if (char.IsLetterOrDigit(c) || c == '.' || c == '-' || c == '_') sb.Append(c);
        }
        string result = sb.ToString();
        return string.IsNullOrEmpty(result) ? "unknown" : result;
    }

    private static bool IsNewer(string remote, string local)
    {
        if (string.IsNullOrWhiteSpace(remote)) return false;
        if (string.IsNullOrWhiteSpace(local)) return true;
        if (Version.TryParse(remote.TrimStart('v', 'V'), out var rv) && Version.TryParse(local.TrimStart('v', 'V'), out var lv))
            return rv > lv;
        return !string.Equals(remote, local, StringComparison.OrdinalIgnoreCase);
    }

    private static string ReadCurrentVersion()
    {
        try
        {
            if (File.Exists(CurrentFile)) return File.ReadAllText(CurrentFile, Encoding.UTF8).Trim();
        }
        catch (Exception e)
        {
            Log("Lecture de current.txt impossible : " + e.Message);
        }
        return null;
    }

    private static string FindLocalExe(string version)
    {
        if (!string.IsNullOrWhiteSpace(version))
        {
            string exe = FindGameExe(Path.Combine(VersionsDir, SanitizeVersion(version)));
            if (exe != null) return exe;
        }
        if (!Directory.Exists(VersionsDir)) return null;
        string newest = null;
        DateTime newestTime = DateTime.MinValue;
        foreach (string dir in Directory.GetDirectories(VersionsDir))
        {
            if (Path.GetFileName(dir).StartsWith(".staging-", StringComparison.Ordinal)) continue;
            string exe = FindGameExe(dir);
            if (exe == null) continue;
            DateTime when = Directory.GetLastWriteTimeUtc(dir);
            if (when > newestTime)
            {
                newestTime = when;
                newest = exe;
            }
        }
        return newest;
    }

    private static string FindGameExe(string dir)
    {
        if (string.IsNullOrEmpty(dir) || !Directory.Exists(dir)) return null;
        string direct = Path.Combine(dir, ExeName);
        if (File.Exists(direct)) return direct;
        string alt = Path.Combine(dir, "Supermarche VR.exe");
        if (File.Exists(alt)) return alt;
        try
        {
            foreach (string file in Directory.GetFiles(dir, "*.exe", SearchOption.AllDirectories))
            {
                string name = Path.GetFileName(file);
                if (name.StartsWith("UnityCrashHandler", StringComparison.OrdinalIgnoreCase)) continue;
                if (string.Equals(name, ExeName, StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(name, "Supermarche VR.exe", StringComparison.OrdinalIgnoreCase))
                    return file;
            }
        }
        catch (Exception)
        {
            // Dossier illisible : considéré comme absent.
        }
        return null;
    }

    private static int Launch(string exePath)
    {
        if (string.IsNullOrEmpty(exePath) || !File.Exists(exePath))
        {
            Console.Error.WriteLine("Exécutable introuvable : " + exePath);
            return 1;
        }
        Log("Lancement : " + exePath);
        var startInfo = new System.Diagnostics.ProcessStartInfo
        {
            FileName = exePath,
            WorkingDirectory = Path.GetDirectoryName(exePath) ?? BaseDir,
            UseShellExecute = true
        };
        System.Diagnostics.Process.Start(startInfo);
        return 0;
    }

    private static string ComputeSha256(string filePath)
    {
        using var stream = File.OpenRead(filePath);
        using var sha = SHA256.Create();
        byte[] hash = sha.ComputeHash(stream);
        var sb = new StringBuilder(hash.Length * 2);
        foreach (byte b in hash) sb.Append(b.ToString("x2"));
        return sb.ToString();
    }

    private static void Log(string message)
    {
        try
        {
            Directory.CreateDirectory(BaseDir);
            File.AppendAllText(LogFile, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + "  " + message + Environment.NewLine, Utf8NoBom);
        }
        catch (Exception)
        {
            // Le journal ne doit jamais empêcher le lancement.
        }
    }

    private static void TryDeleteFile(string path)
    {
        try { if (File.Exists(path)) File.Delete(path); } catch (Exception) { }
    }

    private static void TryDeleteDirectory(string path)
    {
        try { if (Directory.Exists(path)) Directory.Delete(path, true); } catch (Exception) { }
    }
}
