// ---------------------------------------------------------------------------
//  Supermarché VR — lecteur PC Windows (copie exacte du jeu web 1.4.1).
//
//  Ouvre le bundle mono-fichier `index.html` (embarqué à côté de l'exe) dans
//  une fenêtre Chromium WebView2 hors-ligne. Mêmes graphismes, mêmes
//  contrôles et mêmes sauvegardes localStorage que la version web de base.
//  Si WebView2 est indisponible, bascule sur le navigateur par défaut.
// ---------------------------------------------------------------------------
using System.Diagnostics;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace SupermarcheVR.Player;

internal static class Program
{
    [STAThread]
    private static void Main()
    {
        ApplicationConfiguration.Initialize();
        Application.Run(new MainForm());
    }
}

internal sealed class MainForm : Form
{
    private readonly WebView2 _webView;
    private bool _fallbackOpened;

    public MainForm()
    {
        Text = "Supermarché VR";
        Width = 1440;
        Height = 810;
        StartPosition = FormStartPosition.CenterScreen;
        WindowState = FormWindowState.Maximized;
        BackColor = Color.Black;
        KeyPreview = true;

        _webView = new WebView2 { Dock = DockStyle.Fill };
        Controls.Add(_webView);

        Load += async (_, _) => await InitializeWebViewAsync();
        KeyDown += OnKeyDown;
    }

    private void OnKeyDown(object sender, KeyEventArgs e)
    {
        if (e.KeyCode == Keys.F11)
        {
            WindowState = WindowState == FormWindowState.Maximized
                ? FormWindowState.Normal
                : FormWindowState.Maximized;
            e.Handled = true;
        }
        else if (e.KeyCode == Keys.Escape && WindowState == FormWindowState.Maximized)
        {
            // Échap appartient au jeu (menu de réglages) ; ne pas quitter.
            e.Handled = false;
        }
    }

    private async Task InitializeWebViewAsync()
    {
        string baseDir = AppContext.BaseDirectory;
        string indexPath = Path.Combine(baseDir, "index.html");
        if (!File.Exists(indexPath))
        {
            MessageBox.Show(
                "Le fichier index.html du jeu est introuvable à côté de l'exécutable.\n" +
                "Réinstallez Supermarché VR via le lanceur.",
                "Supermarché VR",
                MessageBoxButtons.OK,
                MessageBoxIcon.Error);
            Close();
            return;
        }

        try
        {
            string userDataFolder = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "SupermarcheVR", "WebView2");
            Directory.CreateDirectory(userDataFolder);

            var environment = await CoreWebView2Environment.CreateAsync(null, userDataFolder);
            await _webView.EnsureCoreWebView2Async(environment);

            var core = _webView.CoreWebView2;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.IsZoomControlEnabled = false;
            core.Settings.AreBrowserAcceleratorKeysEnabled = true;

            core.NewWindowRequested += (_, args) =>
            {
                args.Handled = true;
                OpenExternal(args.Uri);
            };

            // Hôte virtuel HTTPS local : contexte sécurisé (pointer lock, etc.)
            core.SetVirtualHostNameToFolderMapping(
                "supermarchevr.local",
                baseDir,
                CoreWebView2HostResourceAccessKind.Allow);
            core.Navigate("https://supermarchevr.local/index.html");
        }
        catch (Exception ex)
        {
            // WebView2 absent ou en échec : ouvrir le jeu exact dans le navigateur.
            OpenFallback(indexPath, ex);
        }
    }

    private void OpenFallback(string indexPath, Exception ex)
    {
        if (_fallbackOpened) return;
        _fallbackOpened = true;
        try
        {
            OpenExternal(new Uri(indexPath).AbsoluteUri);
        }
        catch
        {
            MessageBox.Show(
                "Impossible d'ouvrir le moteur d'affichage WebView2 (" + ex.Message + ").\n" +
                "Installez « Microsoft Edge WebView2 Runtime » puis relancez, ou ouvrez index.html dans Edge/Chrome.",
                "Supermarché VR",
                MessageBoxButtons.OK,
                MessageBoxIcon.Warning);
        }
        Close();
    }

    private static void OpenExternal(string url)
    {
        try
        {
            Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
        }
        catch
        {
            // Ignorer les liens impossibles à ouvrir.
        }
    }
}
