/*
 * Configuracao da pagina do controle na versao web (relay/WebRTC).
 * No desktop nativo, o PhoneControllerServer serve este mesmo caminho
 * /controller_config.js dinamicamente com mode:"lan".
 */
window.CP_CONTROLLER_CONFIG = {
  mode: 'room',
  defaultRelay: 'https://chaos-party-relay.onrender.com'
};
