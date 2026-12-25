// MusicXO Study Mode Companion — Service Worker
// Bridges YouTube tab playback states to MusicXO's local-only loopback server (127.0.0.1:41937).

const MUSICXO_ENDPOINT = 'http://127.0.0.1:41937/study-mode/event';
const detectBrowser = () => {
  const ua = (navigator.userAgent || '').toLowerCase();
  if (ua.includes('edg/')) return 'edge';
  if (ua.includes('chrome/')) return 'chrome';
  return 'other';
};

async function postToMusicXO(body) {
  try {
    await fetch(MUSICXO_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    // MusicXO desktop app is closed or Study Mode loopback is inactive
  }
}

chrome.runtime.onMessage.addListener((message, sender) => {
  const tabId = sender?.tab?.id;
  if (typeof tabId !== 'number') return;

  const browser = detectBrowser();
  if (message?.type === 'study-mode-video-state' && message.payload) {
    postToMusicXO({
      type: 'tab-state',
      browser,
      tabId,
      ...message.payload,
    });
  } else if (message?.type === 'study-mode-tab-idle') {
    postToMusicXO({
      type: 'tab-closed',
      browser,
      tabId,
      ts: Date.now(),
    });
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  postToMusicXO({
    type: 'tab-closed',
    browser: detectBrowser(),
    tabId,
    ts: Date.now(),
  });
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.url && !changeInfo.url.includes('youtube.com/watch') && !changeInfo.url.includes('youtube.com/live/')) {
    postToMusicXO({
      type: 'tab-closed',
      browser: detectBrowser(),
      tabId,
      ts: Date.now(),
    });
  }
});
