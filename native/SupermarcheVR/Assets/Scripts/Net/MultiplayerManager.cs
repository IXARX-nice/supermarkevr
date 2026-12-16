// ---------------------------------------------------------------------------
//  Supermarché VR — multijoueur plug and play sans serveur à héberger.
//
//  Stack : UGS Authentication (anonyme) + Lobby (code à 6 caractères) +
//          Relay (NAT traversal / relais DTLS) + Netcode for GameObjects
//          (transport UnityTransport). Modèle hôte autoritaire.
//
//  Flux hôte :
//    init UGS -> auth anonyme -> création salon privé -> allocation relais
//    -> publication du code relais dans le salon -> StartHost().
//  Flux invité :
//    init UGS -> auth anonyme -> JoinLobbyByCode -> lecture du code relais
//    -> JoinAllocation -> StartClient().
//
//  Le transport est isolé dans cette classe : remplacer UGS par EOS/Photon
//  plus tard ne touche pas au gameplay.
// ---------------------------------------------------------------------------
using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using Unity.Netcode;
using Unity.Netcode.Transports.UTP;
using Unity.Networking.Transport.Relay;
using Unity.Services.Authentication;
using Unity.Services.Core;
using Unity.Services.Lobbies;
using Unity.Services.Lobbies.Models;
using Unity.Services.Relay;
using Unity.Services.Relay.Models;
using UnityEngine;

namespace SupermarcheVR
{
    [DisallowMultipleComponent]
    public class MultiplayerManager : MonoBehaviour
    {
        public const int ProtocolVersion = 1;
        public const int DefaultMaxPlayers = 4;
        private const string LobbyName = "SupermarcheVR";
        private const string RelayDataKey = "relayCode";
        private const string ProtocolDataKey = "protocol";
        private const string TransportConnectionType = "dtls";

        [SerializeField] private int maxPlayers = DefaultMaxPlayers;

        public event Action<string> StatusChanged;
        public event Action<string> InviteCodeChanged;
        public event Action<string> ErrorOccurred;

        public string Status { get; private set; } = "Multijoueur inactif.";
        public string LastError { get; private set; } = "";
        public string CurrentInviteCode { get; private set; } = "";
        public bool IsHost { get; private set; }
        public bool IsBusy { get; private set; }
        public bool IsListening => networkManager != null && networkManager.IsListening;
        public bool IsConnected => networkManager != null && networkManager.IsListening && (networkManager.IsServer || networkManager.IsClient);
        public int ConnectedClients => networkManager != null && networkManager.IsListening ? networkManager.ConnectedClientsIds.Count : 0;

        private NetworkManager networkManager;
        private UnityTransport transport;
        private Lobby activeLobby;
        private bool eventsBound;
        private float lastLobbyHeartbeat;

        private void Awake()
        {
            maxPlayers = Mathf.Clamp(maxPlayers, 2, 8);
        }

        private void Update()
        {
            // Maintient le salon UGS en vie pendant que l'hôte joue (le salon
            // expire après ~30 s sans heartbeat).
            if (activeLobby == null || !IsHost) return;
            if (Time.unscaledTime - lastLobbyHeartbeat < 15f) return;
            lastLobbyHeartbeat = Time.unscaledTime;
            SendLobbyHeartbeatAsync();
        }

        private async void SendLobbyHeartbeatAsync()
        {
            try
            {
                if (activeLobby != null && IsHost)
                    await LobbyService.Instance.SendHeartbeatPingAsync(activeLobby.Id);
            }
            catch (Exception e)
            {
                Debug.LogWarning("[Multiplayer] Heartbeat salon : " + e.Message);
            }
        }

        private void OnDestroy()
        {
            if (networkManager != null)
            {
                UnbindNetworkEvents();
                if (networkManager.IsListening) networkManager.Shutdown();
            }
        }

        /// <summary>Initialise UGS et connecte un joueur anonymement (aucun compte).</summary>
        public async Task<bool> EnsureServicesAsync()
        {
            try
            {
                if (UnityServices.State != ServicesInitializationState.Initialized)
                    await UnityServices.InitializeAsync();

                if (!AuthenticationService.Instance.IsSignedIn)
                    await AuthenticationService.Instance.SignInAnonymouslyAsync();

                return true;
            }
            catch (Exception e)
            {
                SetError("Services en ligne indisponibles : " + e.Message);
                return false;
            }
        }

        /// <summary>Héberge une partie et retourne le code d'invitation SM-XXXXXX (ou null).</summary>
        public async Task<string> HostAsync()
        {
            if (IsBusy) return null;
            IsBusy = true;
            LastError = "";
            SetStatus("Connexion aux services en ligne…");
            Lobby createdLobby = null;
            try
            {
                if (!await EnsureServicesAsync()) return null;

                EnsureNetworkManager();
                if (networkManager.IsListening) ShutdownNetwork();

                SetStatus("Création du salon…");
                createdLobby = await LobbyService.Instance.CreateLobbyAsync(
                    LobbyName,
                    maxPlayers,
                    new CreateLobbyOptions
                    {
                        IsPrivate = true,
                        Data = new Dictionary<string, DataObject>
                        {
                            { ProtocolDataKey, new DataObject(DataObject.VisibilityOptions.Member, ProtocolVersion.ToString()) }
                        }
                    });
                activeLobby = createdLobby;
                lastLobbyHeartbeat = Time.unscaledTime;

                SetStatus("Création du relais…");
                Allocation allocation = await RelayService.Instance.CreateAllocationAsync(maxPlayers - 1);
                string relayJoinCode = await RelayService.Instance.GetJoinCodeAsync(allocation.AllocationId);

                try
                {
                    await LobbyService.Instance.UpdateLobbyAsync(
                        createdLobby.Id,
                        new UpdateLobbyOptions
                        {
                            Data = new Dictionary<string, DataObject>
                            {
                                { RelayDataKey, new DataObject(DataObject.VisibilityOptions.Member, relayJoinCode) }
                            }
                        });
                }
                catch (Exception)
                {
                    // Ne pas laisser de salon orphelin si la publication échoue.
                    try { await LobbyService.Instance.DeleteLobbyAsync(createdLobby.Id); } catch (Exception) { }
                    activeLobby = null;
                    throw;
                }

                var relayData = new RelayServerData(allocation, TransportConnectionType);
                transport.SetRelayServerData(relayData);

                if (!networkManager.StartHost())
                    throw new Exception("StartHost() a échoué (transport non prêt).");

                IsHost = true;
                string formatted = InviteCode.Format(createdLobby.LobbyCode);
                if (formatted == null)
                    throw new Exception("Code de salon inattendu : " + createdLobby.LobbyCode);
                InviteCodeChanged?.Invoke(formatted);
                SetCode(formatted);
                SetStatus("Salon hébergé. Code d'invitation : " + formatted);
                return formatted;
            }
            catch (Exception e)
            {
                if (activeLobby != null && createdLobby != null)
                {
                    try { await LobbyService.Instance.DeleteLobbyAsync(createdLobby.Id); } catch (Exception) { }
                }
                activeLobby = null;
                ShutdownNetwork();
                IsHost = false;
                SetError("Hébergement impossible : " + e.Message);
                return null;
            }
            finally
            {
                IsBusy = false;
            }
        }

        /// <summary>Rejoint une partie via un code SM-XXXXXX (ou le code brut).</summary>
        public async Task<bool> JoinAsync(string inputCode)
        {
            if (IsBusy) return false;
            string rawCode = InviteCode.Normalize(inputCode);
            if (rawCode == null)
            {
                SetError("Code d'invitation invalide (format attendu : SM-XXXXXX).");
                return false;
            }

            IsBusy = true;
            LastError = "";
            SetStatus("Connexion aux services en ligne…");
            Lobby joinedLobby = null;
            try
            {
                if (!await EnsureServicesAsync()) return false;

                EnsureNetworkManager();
                if (networkManager.IsListening) ShutdownNetwork();

                SetStatus("Recherche du salon…");
                joinedLobby = await LobbyService.Instance.JoinLobbyByCodeAsync(rawCode);
                activeLobby = joinedLobby;
                lastLobbyHeartbeat = Time.unscaledTime;

                if (joinedLobby.Data != null && joinedLobby.Data.TryGetValue(ProtocolDataKey, out var protocolObj) &&
                    protocolObj != null && !string.IsNullOrEmpty(protocolObj.Value))
                {
                    int remoteProtocol;
                    if (!int.TryParse(protocolObj.Value, out remoteProtocol) || remoteProtocol != ProtocolVersion)
                        throw new Exception("Version de protocole incompatible (hôte : " + protocolObj.Value + ", jeu : " + ProtocolVersion + ").");
                }

                if (joinedLobby.Data == null || !joinedLobby.Data.TryGetValue(RelayDataKey, out var relayObj) ||
                    relayObj == null || string.IsNullOrEmpty(relayObj.Value))
                    throw new Exception("Ce salon ne publie pas de code relais.");

                SetStatus("Connexion au relais…");
                JoinAllocation joinAllocation = await RelayService.Instance.JoinAllocationAsync(relayObj.Value);
                var relayData = new RelayServerData(joinAllocation, TransportConnectionType);
                transport.SetRelayServerData(relayData);

                if (!networkManager.StartClient())
                    throw new Exception("StartClient() a échoué (transport non prêt).");

                IsHost = false;
                string formatted = InviteCode.Format(rawCode);
                InviteCodeChanged?.Invoke(formatted);
                SetCode(formatted);
                SetStatus("Connexion en cours vers l'hôte…");
                return true;
            }
            catch (Exception e)
            {
                if (joinedLobby != null)
                {
                    string playerId = AuthenticationService.Instance.IsSignedIn ? AuthenticationService.Instance.PlayerId : null;
                    if (!string.IsNullOrEmpty(playerId))
                    {
                        try { await LobbyService.Instance.RemovePlayerAsync(joinedLobby.Id, playerId); } catch (Exception) { }
                    }
                }
                activeLobby = null;
                ShutdownNetwork();
                IsHost = false;
                SetError("Connexion impossible : " + e.Message);
                return false;
            }
            finally
            {
                IsBusy = false;
            }
        }

        /// <summary>Quitte la partie et le salon (supprime le salon si hôte).</summary>
        public void Leave()
        {
            Lobby lobbyToClean = activeLobby;
            bool wasHost = IsHost;
            activeLobby = null;
            ShutdownNetwork();
            IsHost = false;
            SetCode("");
            SetStatus("Multijoueur inactif.");
            if (lobbyToClean != null)
            {
                if (wasHost) DeleteLobbyAsync(lobbyToClean.Id);
                else RemovePlayerFromLobbyAsync(lobbyToClean.Id);
            }
        }

        private async void DeleteLobbyAsync(string lobbyId)
        {
            try { await LobbyService.Instance.DeleteLobbyAsync(lobbyId); }
            catch (Exception e) { Debug.LogWarning("[Multiplayer] Suppression salon : " + e.Message); }
        }

        private async void RemovePlayerFromLobbyAsync(string lobbyId)
        {
            try
            {
                if (AuthenticationService.Instance.IsSignedIn)
                    await LobbyService.Instance.RemovePlayerAsync(lobbyId, AuthenticationService.Instance.PlayerId);
            }
            catch (Exception e)
            {
                Debug.LogWarning("[Multiplayer] Sortie du salon : " + e.Message);
            }
        }

        private void EnsureNetworkManager()
        {
            if (networkManager == null)
            {
                networkManager = NetworkManager.Singleton;
                if (networkManager == null)
                    networkManager = UnityEngine.Object.FindFirstObjectByType<NetworkManager>();
                if (networkManager == null)
                {
                    var go = new GameObject("NetworkManager");
                    networkManager = go.AddComponent<NetworkManager>();
                }
            }

            if (transport == null)
                transport = networkManager.GetComponent<UnityTransport>();
            if (transport == null)
                transport = networkManager.gameObject.AddComponent<UnityTransport>();

            if (networkManager.NetworkConfig == null)
                networkManager.NetworkConfig = new NetworkConfig();
            networkManager.NetworkConfig.NetworkTransport = transport;
            networkManager.NetworkConfig.EnableSceneManagement = false;

            if (!eventsBound)
            {
                eventsBound = true;
                networkManager.OnClientConnectedCallback += HandleClientConnected;
                networkManager.OnClientDisconnectCallback += HandleClientDisconnected;
                networkManager.OnServerStarted += HandleServerStarted;
                networkManager.OnTransportFailure += HandleTransportFailure;
            }
        }

        private void UnbindNetworkEvents()
        {
            if (!eventsBound || networkManager == null) return;
            eventsBound = false;
            networkManager.OnClientConnectedCallback -= HandleClientConnected;
            networkManager.OnClientDisconnectCallback -= HandleClientDisconnected;
            networkManager.OnServerStarted -= HandleServerStarted;
            networkManager.OnTransportFailure -= HandleTransportFailure;
        }

        private void ShutdownNetwork()
        {
            if (networkManager != null && networkManager.IsListening)
                networkManager.Shutdown();
        }

        private void HandleServerStarted()
        {
            if (IsHost)
                SetStatus("Salon hébergé. En attente de joueurs… Code : " + CurrentInviteCode);
        }

        private void HandleClientConnected(ulong clientId)
        {
            if (networkManager == null) return;
            if (networkManager.IsServer)
            {
                SetStatus("Salon hébergé (" + networkManager.ConnectedClientsIds.Count + "/" + maxPlayers + " joueurs). Code : " + CurrentInviteCode);
            }
            else
            {
                SetStatus("Connecté à la partie !");
            }
        }

        private void HandleClientDisconnected(ulong clientId)
        {
            if (networkManager == null) return;
            if (networkManager.IsServer)
            {
                SetStatus("Salon hébergé (" + networkManager.ConnectedClientsIds.Count + "/" + maxPlayers + " joueurs). Code : " + CurrentInviteCode);
            }
            else if (clientId == networkManager.LocalClientId)
            {
                SetError("Connexion perdue avec l'hôte.");
                SetStatus("Déconnecté.");
            }
        }

        private void HandleTransportFailure()
        {
            SetError("Erreur de transport réseau (relais injoignable).");
            SetStatus("Connexion interrompue.");
        }

        private void SetStatus(string message)
        {
            Status = message;
            StatusChanged?.Invoke(Status);
        }

        private void SetCode(string code)
        {
            CurrentInviteCode = code ?? "";
        }

        private void SetError(string message)
        {
            LastError = message ?? "";
            Debug.LogWarning("[Multiplayer] " + LastError);
            ErrorOccurred?.Invoke(LastError);
        }
    }
}
