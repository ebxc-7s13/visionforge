package io.github.ebxc.visionforge.alpha020;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import android.widget.*;
import android.view.WindowInsets;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import static android.Manifest.permission.CAMERA;

public final class MainActivity extends Activity {
    private static final String BASE = "https://appassets.androidplatform.net/";
    private WebView web;
    private PermissionRequest pending;
    private ValueCallback<Uri[]> picker;
    private String export;
    private boolean active;

    private void message(String text) {
        Toast.makeText(this, text, Toast.LENGTH_LONG).show();
    }

    private static String mime(String path) {
        if (path.endsWith(".wasm")) return "application/wasm";
        if (path.endsWith(".js")) return "text/javascript";
        if (path.endsWith(".webmanifest")) return "application/manifest+json";
        String type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(
            MimeTypeMap.getFileExtensionFromUrl(path));
        return type == null ? "application/octet-stream" : type;
    }

    private static boolean model(String url) {
        return url.matches("https://storage[.]googleapis[.]com/mediapipe-models/object_detector/(ssd_mobilenet_v2|efficientdet_lite0)/float32/1/(ssd_mobilenet_v2|efficientdet_lite0)[.]tflite");
    }

    private final class LocalContent extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            String url = req.getUrl().toString();
            if (model(url)) return null;
            if (url.startsWith(BASE)) {
                String path = req.getUrl().getPath().substring(1);
                if (path.isEmpty()) path = "index.html";
                if (!path.contains("..") && !path.startsWith("/")) {
                    try {
                        return new WebResourceResponse(mime(path), null, getAssets().open(path));
                    } catch (IOException ignored) { }
                }
            }
            return new WebResourceResponse("text/plain","UTF-8",404,"Not found",null,
                new ByteArrayInputStream(new byte[0]));
        }
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            if (req.hasGesture() && req.isForMainFrame() && model(req.getUrl().toString())) {
                try { startActivity(new Intent(Intent.ACTION_VIEW,req.getUrl())); }
                catch (Exception e) { message("No download handler available"); }
            }
            return true;
        }
    }

    private final class Controls extends WebChromeClient {
        @Override public void onPermissionRequest(PermissionRequest req) {
            if (!active || !Uri.parse(BASE).buildUpon().path("").build().equals(req.getOrigin().buildUpon().path("").build()) || pending != null ||
                !Arrays.asList(req.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) {
                req.deny(); return;
            }
            if (checkSelfPermission(CAMERA) == PackageManager.PERMISSION_GRANTED) {
                req.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            } else {
                pending = req;
                requestPermissions(new String[]{CAMERA},1);
            }
        }
        @Override public void onPermissionRequestCanceled(PermissionRequest req) {
            if (pending == req) pending = null;
        }
        @Override public boolean onShowFileChooser(WebView w, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (picker != null || !active) return false;
            picker = callback;
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
            for (String type: params.getAcceptTypes()) {
                if (type.startsWith("image/") || type.startsWith("video/")) {
                    i.putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"image/*","video/*"}); break;
                }
            }
            try { startActivityForResult(i,2); }
            catch (Exception e) { picker = null; callback.onReceiveValue(null); message("No file picker"); }
            return true;
        }
    }

    public final class Files {
        @JavascriptInterface public void save(String name, String text) {
            if (text == null || text.length() > 262144 ||
                !("events.csv".equals(name) || "settings.json".equals(name))) return;
            runOnUiThread(() -> {
                if (!active || export != null || !BASE.equals(web.getUrl())) return;
                export = text;
                try {
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE)
                        .setType(name.endsWith(".csv") ? "text/csv" : "application/json")
                        .putExtra(Intent.EXTRA_TITLE,name),3);
                } catch (Exception e) { export = null; message("Cannot open save dialog"); }
            });
        }
    }
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout layout = new FrameLayout(this);
        layout.setOnApplyWindowInsetsListener((v,insets) -> {
            v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());
            return insets;
        });
        web = new WebView(this);
        layout.addView(web);
        setContentView(layout);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptCookie(false);
        web.setWebViewClient(new LocalContent());
        web.setWebChromeClient(new Controls());
        web.addJavascriptInterface(new Files(),"VisionForgeFiles");
        web.loadUrl(BASE);
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] grants) {
        super.onRequestPermissionsResult(code,permissions,grants);
        if (code == 1 && pending != null) {
            PermissionRequest req = pending; pending = null;
            if (grants.length == 1 && grants[0] == PackageManager.PERMISSION_GRANTED && BASE.equals(web.getUrl()))
                req.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            else req.deny();
        }
    }
    @Override protected void onActivityResult(int code,int result,Intent data) {
        super.onActivityResult(code,result,data);
        Uri u = result == RESULT_OK && data != null ? data.getData() : null;
        if (u != null && !"content".equals(u.getScheme())) u = null;
        if (code == 2 && picker != null) {
            ValueCallback<Uri[]> cb = picker; picker = null;
            cb.onReceiveValue(u == null ? null : new Uri[]{u});
        }
        if (code == 3 && export != null) {
            String body = export; export = null;
            if (u == null) return;
            final Uri target = u;
            new Thread(() -> {
                try (OutputStream out = getContentResolver().openOutputStream(target,"wt")) {
                    out.write(body.getBytes(StandardCharsets.UTF_8));
                } catch (Exception e) { runOnUiThread(() -> message("Export failed")); }
            }).start();
        }
    }
    @Override protected void onResume() { super.onResume(); active = true; web.onResume(); }
    @Override protected void onPause() { active = false; web.onPause(); super.onPause(); }
    @Override protected void onStop() {
        web.evaluateJavascript("document.querySelector('video')?.srcObject?.getTracks().forEach(t=>t.stop())",null);
        super.onStop();
    }
    @Override protected void onDestroy() {
        if (pending != null) pending.deny();
        if (picker != null) picker.onReceiveValue(null);
        web.destroy();
        super.onDestroy();
    }
}
