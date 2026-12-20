package com.example.whatsappmanager;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebSettings;
import android.view.View;
import android.view.inputmethod.InputMethodManager;
import android.content.Context;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.graphics.Color;
import android.graphics.Typeface;
import android.content.SharedPreferences;
import android.net.Uri;
import android.widget.Toast;

public class MainActivity extends Activity {
    private static final String PREFS = "manager_settings";
    private static final String KEY_URL = "server_url";
    private EditText urlInput;
    private WebView webView;
    private LinearLayout setupPanel;

    @Override public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        showSetup();
    }

    private void showSetup() {
        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        String saved = prefs.getString(KEY_URL, "");

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(22), dp(28), dp(22), dp(20));
        root.setBackgroundColor(Color.rgb(243,245,248));

        TextView title = new TextView(this);
        title.setText("WhatsApp Account Manager");
        title.setTextSize(23);
        title.setTypeface(null, Typeface.BOLD);
        title.setTextColor(Color.rgb(23,32,42));
        root.addView(title);

        TextView info = new TextView(this);
        info.setText("আপনার চালু করা dashboard server-এর HTTPS ঠিকানা দিন। উদাহরণ: https://your-domain.com");
        info.setTextSize(15);
        info.setTextColor(Color.DKGRAY);
        LinearLayout.LayoutParams ip = new LinearLayout.LayoutParams(-1, -2);
        ip.topMargin = dp(14);
        root.addView(info, ip);

        urlInput = new EditText(this);
        urlInput.setSingleLine(true);
        urlInput.setHint("https://your-domain.com");
        urlInput.setInputType( android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_URI );
        urlInput.setText(saved);
        LinearLayout.LayoutParams up = new LinearLayout.LayoutParams(-1, -2);
        up.topMargin = dp(18);
        root.addView(urlInput, up);

        Button connect = new Button(this);
        connect.setText("Connect to Dashboard");
        LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(-1, -2);
        bp.topMargin = dp(12);
        root.addView(connect, bp);

        TextView note = new TextView(this);
        note.setText("নোট: এই Android অ্যাপটি dashboard-এর মোবাইল ক্লায়েন্ট। WhatsApp সেশন চালাতে backend server চালু থাকতে হবে। নিরাপত্তার জন্য HTTPS ব্যবহার করুন।");
        note.setTextSize(13);
        note.setTextColor(Color.GRAY);
        LinearLayout.LayoutParams np = new LinearLayout.LayoutParams(-1, -2);
        np.topMargin = dp(18);
        root.addView(note, np);

        connect.setOnClickListener(v -> {
            String url = urlInput.getText().toString().trim();
            if (url.endsWith("/")) url = url.substring(0, url.length()-1);
            Uri uri = Uri.parse(url);
            if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null) {
                Toast.makeText(this, "সঠিক HTTPS URL দিন", Toast.LENGTH_LONG).show();
                return;
            }
            prefs.edit().putString(KEY_URL, url).apply();
            ((InputMethodManager)getSystemService(Context.INPUT_METHOD_SERVICE))
                .hideSoftInputFromWindow(urlInput.getWindowToken(), 0);
            openDashboard(url);
        });

        setContentView(root);
    }

    private void openDashboard(String url) {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setPadding(dp(8), dp(4), dp(8), dp(4));
        bar.setBackgroundColor(Color.rgb(23,105,170));

        Button settings = new Button(this);
        settings.setText("Server");
        bar.addView(settings, new LinearLayout.LayoutParams(-2, -2));
        root.addView(bar);

        webView = new WebView(this);
        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setLoadsImagesAutomatically(true);
        ws.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        webView.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri target = request.getUrl();
                if ("https".equalsIgnoreCase(target.getScheme()) &&
                    target.getHost() != null && target.getHost().equals(Uri.parse(url).getHost())) return false;
                return true;
            }
        });
        webView.setWebChromeClient(new WebChromeClient());
        root.addView(webView, new LinearLayout.LayoutParams(-1, 0, 1));
        settings.setOnClickListener(v -> {
            if (webView != null) webView.destroy();
            showSetup();
        });
        setContentView(root);
        webView.loadUrl(url);
    }

    @Override public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }

    private int dp(int value) {
        return (int)(value * getResources().getDisplayMetrics().density + 0.5f);
    }

    @Override protected void onDestroy() {
        if (webView != null) webView.destroy();
        super.onDestroy();
    }
}
