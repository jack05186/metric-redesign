// Cloudflare Pages automatically injects <script src="/chatbot.js" defer>
// into any HTML response it serves. We don't use that hook — our real chat
// widget is chat-widget.js — but we ship this stub so the auto-injected
// script resolves to valid (empty) JavaScript instead of a 404 that returns
// HTML and throws "Unexpected token '<'" in the console.
// If you want the auto-injected hook to actually do something, put your
// chatbot initialization code here. Otherwise leave this as a no-op.
(function () {
    'use strict';
    // Intentionally empty.
})();
