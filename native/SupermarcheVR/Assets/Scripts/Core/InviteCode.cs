// ---------------------------------------------------------------------------
//  Supermarché VR — code d'invitation court, affiché SM-XXXXXX.
//  Le code brut (6 caractères A-Z / 0-9) est le code de salon UGS. Le préfixe
//  « SM- » est purement cosmétique : la saisie tolère espaces, minuscules,
//  tirets et absence de préfixe.
// ---------------------------------------------------------------------------
using System.Text;

namespace SupermarcheVR
{
    public static class InviteCode
    {
        public const int RawLength = 6;
        public const string Prefix = "SM-";

        /// <summary>Retourne le code brut (6 caractères) ou null si invalide.</summary>
        public static string Normalize(string input)
        {
            if (string.IsNullOrWhiteSpace(input)) return null;
            string upper = input.Trim().ToUpperInvariant();
            var sb = new StringBuilder(RawLength + 2);
            for (int i = 0; i < upper.Length; i++)
            {
                char c = upper[i];
                if ((c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9')) sb.Append(c);
            }
            string raw = sb.ToString();
            if (raw.Length > RawLength && raw.StartsWith("SM")) raw = raw.Substring(2);
            return raw.Length == RawLength ? raw : null;
        }

        /// <summary>Formate un code valide en « SM-XXXXXX », ou null.</summary>
        public static string Format(string input)
        {
            string raw = Normalize(input);
            return raw == null ? null : Prefix + raw;
        }

        public static bool IsValid(string input)
        {
            return Normalize(input) != null;
        }
    }
}
