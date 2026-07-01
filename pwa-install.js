/**
 * PWA Install Banner for MetricVault AI
 * Handles app installation prompts with cross-platform support
 */

class PWAInstallBanner {
  constructor(options = {}) {
    this.options = {
      dismissDuration: 7 * 24 * 60 * 60 * 1000, // 7 days in milliseconds
      position: options.position || 'top', // 'top' or 'bottom'
      ...options
    };

    this.deferredPrompt = null;
    this.bannerElement = null;
    this.dismissedUntil = this.getDismissedUntil();
    this.isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    this.isAndroid = /Android/.test(navigator.userAgent);
    this.isAlreadyInstalled = this.checkIfInstalled();

    this.init();
  }

  /**
   * Initialize the banner
   */
  init() {
    // Inject CSS styles
    this.injectStyles();

    // Check if should show banner
    if (this.isAlreadyInstalled) {
      return;
    }

    if (this.isDismissed()) {
      return;
    }

    // Listen for beforeinstallprompt event (Android/Chrome)
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferredPrompt = e;
      this.showBanner();
    });

    // Show banner on iOS even without beforeinstallprompt
    if (this.isIOS && !this.isAlreadyInstalled && !this.isDismissed()) {
      this.showBanner();
    }

    // Listen for app installed event
    window.addEventListener('appinstalled', () => {
      this.handleInstalled();
    });

    // If no beforeinstallprompt event fires within 5 seconds and not iOS,
    // check if we should show for Android without the event
    setTimeout(() => {
      if (!this.deferredPrompt && this.isAndroid && !this.isDismissed() && !this.isAlreadyInstalled) {
        this.showBanner();
      }
    }, 5000);
  }

  /**
   * Check if app is already installed
   */
  checkIfInstalled() {
    return window.matchMedia('(display-mode: standalone)').matches ||
           window.navigator.standalone === true;
  }

  /**
   * Check if banner has been dismissed
   */
  isDismissed() {
    if (!this.dismissedUntil) {
      return false;
    }

    if (Date.now() > this.dismissedUntil) {
      localStorage.removeItem('pwa-banner-dismissed-until');
      return false;
    }

    return true;
  }

  /**
   * Get dismiss expiration timestamp
   */
  getDismissedUntil() {
    const stored = localStorage.getItem('pwa-banner-dismissed-until');
    return stored ? parseInt(stored, 10) : null;
  }

  /**
   * Inject CSS styles into the document
   */
  injectStyles() {
    const style = document.createElement('style');
    style.textContent = `
      .pwa-install-banner {
        position: fixed;
        ${this.options.position}: 0;
        left: 0;
        right: 0;
        z-index: 9999;
        padding: 16px 20px;
        background: linear-gradient(135deg, #7c5cfc, #D946A8);
        color: #ffffff;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
        animation: pwa-slide-in 0.3s ease-out forwards;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        border-radius: ${this.options.position === 'top' ? '0 0 12px 12px' : '12px 12px 0 0'};
      }

      @keyframes pwa-slide-in {
        from {
          transform: translateY(${this.options.position === 'top' ? '-100%' : '100%'});
          opacity: 0;
        }
        to {
          transform: translateY(0);
          opacity: 1;
        }
      }

      .pwa-install-banner.pwa-slide-out {
        animation: pwa-slide-out 0.3s ease-in forwards;
      }

      @keyframes pwa-slide-out {
        from {
          transform: translateY(0);
          opacity: 1;
        }
        to {
          transform: translateY(${this.options.position === 'top' ? '-100%' : '100%'});
          opacity: 0;
        }
      }

      .pwa-banner-content {
        display: flex;
        align-items: center;
        gap: 16px;
        flex: 1;
        min-width: 0;
      }

      .pwa-banner-text {
        font-size: 15px;
        font-weight: 500;
        line-height: 1.4;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .pwa-banner-actions {
        display: flex;
        gap: 12px;
        align-items: center;
        flex-shrink: 0;
      }

      .pwa-install-btn {
        background-color: #ffffff;
        color: #7c5cfc;
        border: none;
        padding: 8px 16px;
        border-radius: 6px;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
        transition: all 0.2s ease;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
      }

      .pwa-install-btn:hover {
        background-color: #f5f5f5;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
        transform: translateY(-1px);
      }

      .pwa-install-btn:active {
        transform: translateY(0);
      }

      .pwa-dismiss-btn {
        background-color: rgba(255, 255, 255, 0.2);
        color: #ffffff;
        border: none;
        padding: 8px;
        border-radius: 6px;
        font-size: 20px;
        font-weight: 300;
        cursor: pointer;
        width: 32px;
        height: 32px;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all 0.2s ease;
        flex-shrink: 0;
      }

      .pwa-dismiss-btn:hover {
        background-color: rgba(255, 255, 255, 0.3);
      }

      .pwa-dismiss-btn:active {
        background-color: rgba(255, 255, 255, 0.4);
      }

      /* iOS specific styling */
      .pwa-banner-ios .pwa-banner-text {
        white-space: normal;
        overflow: visible;
        text-overflow: unset;
      }

      /* Mobile responsive */
      @media (max-width: 640px) {
        .pwa-install-banner {
          padding: 12px 16px;
          flex-direction: column;
          align-items: stretch;
          border-radius: 0;
          gap: 12px;
        }

        .pwa-banner-content {
          flex-direction: column;
          align-items: flex-start;
          gap: 8px;
        }

        .pwa-banner-text {
          white-space: normal;
          overflow: visible;
          text-overflow: unset;
          width: 100%;
        }

        .pwa-banner-actions {
          width: 100%;
          gap: 8px;
        }

        .pwa-install-btn {
          flex: 1;
          padding: 10px 16px;
          font-size: 15px;
        }

        .pwa-dismiss-btn {
          width: 28px;
          height: 28px;
        }
      }

      /* Dark theme support */
      @media (prefers-color-scheme: dark) {
        .pwa-install-banner {
          background: linear-gradient(135deg, #6b4ef5, #c734a8);
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
        }

        .pwa-install-btn {
          background-color: #f8f8f8;
          color: #6b4ef5;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
        }

        .pwa-install-btn:hover {
          background-color: #efefef;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
        }
      }

      /* Reduced motion support */
      @media (prefers-reduced-motion: reduce) {
        .pwa-install-banner,
        .pwa-install-banner.pwa-slide-out {
          animation: none;
        }
      }
    `;
    document.head.appendChild(style);
  }

  /**
   * Show the install banner
   */
  showBanner() {
    if (this.bannerElement) {
      return;
    }

    this.bannerElement = document.createElement('div');
    this.bannerElement.className = `pwa-install-banner ${this.isIOS ? 'pwa-banner-ios' : ''}`;

    const bannerContent = document.createElement('div');
    bannerContent.className = 'pwa-banner-content';

    const bannerText = document.createElement('div');
    bannerText.className = 'pwa-banner-text';
    bannerText.textContent = 'Get the MetricVault AI App — Install for the best experience';

    bannerContent.appendChild(bannerText);

    const bannerActions = document.createElement('div');
    bannerActions.className = 'pwa-banner-actions';

    const installBtn = document.createElement('button');
    installBtn.className = 'pwa-install-btn';
    installBtn.textContent = this.isIOS ? 'Add to Home Screen' : 'Install';
    installBtn.addEventListener('click', () => this.handleInstallClick());

    const dismissBtn = document.createElement('button');
    dismissBtn.className = 'pwa-dismiss-btn';
    dismissBtn.textContent = '×';
    dismissBtn.setAttribute('aria-label', 'Dismiss install banner');
    dismissBtn.addEventListener('click', () => this.handleDismiss());

    bannerActions.appendChild(installBtn);
    bannerActions.appendChild(dismissBtn);

    this.bannerElement.appendChild(bannerContent);
    this.bannerElement.appendChild(bannerActions);

    document.body.insertBefore(
      this.bannerElement,
      document.body.firstChild
    );

    // Adjust body padding to account for banner
    this.adjustBodyPadding();

    // Listen for window resize to adjust padding on mobile
    window.addEventListener('resize', () => this.adjustBodyPadding());
  }

  /**
   * Adjust body padding based on banner height
   */
  adjustBodyPadding() {
    if (!this.bannerElement) return;

    const bannerHeight = this.bannerElement.offsetHeight;
    const paddingProperty = this.options.position === 'top' ? 'paddingTop' : 'paddingBottom';

    document.body.style[paddingProperty] = `${bannerHeight}px`;
  }

  /**
   * Handle install button click
   */
  handleInstallClick() {
    if (this.isIOS) {
      // Show iOS instructions
      this.showIOSInstructions();
      return;
    }

    if (this.deferredPrompt) {
      this.deferredPrompt.prompt();
      this.deferredPrompt.userChoice.then((choiceResult) => {
        if (choiceResult.outcome === 'accepted') {
          this.handleInstalled();
        } else {
          this.handleDismiss();
        }
        this.deferredPrompt = null;
      });
    }
  }

  /**
   * Show iOS installation instructions
   */
  showIOSInstructions() {
    alert(
      'To install MetricVault AI on your iPhone or iPad:\n\n' +
      '1. Tap the Share button (box with arrow) at the bottom of Safari\n' +
      '2. Scroll down and tap "Add to Home Screen"\n' +
      '3. Tap "Add" to confirm\n\n' +
      'The app will now appear on your home screen!'
    );
  }

  /**
   * Handle successful installation
   */
  handleInstalled() {
    this.removeBanner();
    // Store that app has been installed
    localStorage.removeItem('pwa-banner-dismissed-until');
  }

  /**
   * Handle banner dismissal
   */
  handleDismiss() {
    const dismissUntil = Date.now() + this.options.dismissDuration;
    localStorage.setItem('pwa-banner-dismissed-until', dismissUntil.toString());
    this.removeBanner();
  }

  /**
   * Remove banner from DOM with animation
   */
  removeBanner() {
    if (!this.bannerElement) return;

    this.bannerElement.classList.add('pwa-slide-out');

    setTimeout(() => {
      if (this.bannerElement && this.bannerElement.parentNode) {
        this.bannerElement.parentNode.removeChild(this.bannerElement);
        this.bannerElement = null;

        // Reset body padding
        document.body.style.paddingTop = '';
        document.body.style.paddingBottom = '';
      }
    }, 300);
  }

  /**
   * Manually show the banner again (resets dismiss)
   */
  resetDismissal() {
    localStorage.removeItem('pwa-banner-dismissed-until');
    this.dismissedUntil = null;
    if (!this.isAlreadyInstalled) {
      this.showBanner();
    }
  }

  /**
   * Destroy the banner completely
   */
  destroy() {
    this.removeBanner();
    window.removeEventListener('beforeinstallprompt', this.handleBeforeInstallPrompt);
    window.removeEventListener('appinstalled', this.handleInstalled);
  }
}

/**
 * Auto-initialize PWA Install Banner on DOM ready
 * Can be customized by setting window.PWAInstallBannerOptions before this script loads
 */
function initPWAInstallBanner() {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      const options = window.PWAInstallBannerOptions || {};
      window.PWAInstallBanner = new PWAInstallBanner(options);
    });
  } else {
    const options = window.PWAInstallBannerOptions || {};
    window.PWAInstallBanner = new PWAInstallBanner(options);
  }
}

// Initialize on script load
initPWAInstallBanner();

/**
 * Service Worker Registration Helper
 * Call this function to register the service worker for PWA functionality
 */
window.registerServiceWorker = function(swPath = '/sw.js') {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register(swPath)
      .then((registration) => {
        console.log('Service Worker registered:', registration);

        // Check for updates periodically
        setInterval(() => {
          registration.update();
        }, 60000); // Check every 60 seconds

        return registration;
      })
      .catch((error) => {
        console.error('Service Worker registration failed:', error);
      });
  } else {
    console.warn('Service Workers not supported in this browser');
  }
};

/**
 * Example Service Worker Registration
 * Uncomment or call this when ready to register the service worker
 * window.registerServiceWorker('/sw.js');
 */
