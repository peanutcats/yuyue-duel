// Public matchmaking uses the same authority service as the WeChat client.
// Leave serverUrl empty when /ws is reverse-proxied on this website's origin.
// For a separate service, set a public wss:// URL and allow this site's Origin.
(window.YY ||= {}).MATCH_CONFIG = { serverUrl: '', enabled: true, accountEnabled: true, accountApiUrl: '' };
// For a separate account service, accountApiUrl is its HTTPS origin (without /api).
// Set accountRequired: true when the match server requires signed-in players.
// Browser association is approved inside the WeChat game; no AppSecret belongs here.
