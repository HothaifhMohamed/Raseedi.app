package com.raseedi.app;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import com.google.android.gms.ads.MobileAds;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        try {
            EdgeToEdge.enable(this);
        } catch (Throwable ignored) {
            // Non-fatal: continue startup even if edge-to-edge setup fails on a device ROM.
        }

        // Guard WebView Ads registration so missing/unavailable Play Services or a null
        // Bridge (e.g. WebView fallback layout) can never crash app startup.
        if (this.bridge != null) {
            try {
                final WebView webView = this.bridge.getWebView();
                if (webView != null) {
                    webView.post(() -> {
                        try {
                            MobileAds.registerWebView(webView);
                        } catch (Throwable ignored) {
                            // Non-fatal: app must still launch cleanly without WebView Ads registration.
                        }
                    });
                }
            } catch (Throwable ignored) {
                // Non-fatal
            }
        }
    }
}
