package io.github.ebxc.visionforge.alpha020;
import android.app.*;
import android.content.Intent;
import android.os.Bundle;
import android.view.*;
import android.webkit.WebView;
import java.util.concurrent.*;

public class Smoke extends Instrumentation {
    private WebView find(View v) {
        if (v instanceof WebView) return (WebView)v;
        if (v instanceof ViewGroup) {
            ViewGroup g = (ViewGroup)v;
            for (int i=0;i<g.getChildCount();i++) {
                WebView web = find(g.getChildAt(i));
                if (web != null) return web;
            }
        }
        return null;
    }
    private String js(Activity a,String source) throws Exception {
        ArrayBlockingQueue<String> q = new ArrayBlockingQueue<>(1);
        runOnMainSync(() -> find(a.getWindow().getDecorView()).evaluateJavascript(source, s -> q.offer(s)));
        return q.poll(10,TimeUnit.SECONDS);
    }
    @Override public void onCreate(Bundle args) { super.onCreate(args); start(); }
    @Override public void onStart() {
        Bundle out = new Bundle();
        try {
            String pkg = getTargetContext().getPackageName();
            Activity a = startActivitySync(new Intent().setClassName(pkg,pkg+".MainActivity").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            for(int i=0;i<45;i++){
                if ("true".equals(js(a,"Boolean(document.querySelector('button.primary') && document.querySelector('video').readyState>=2)"))) break;
                Thread.sleep(1000);
            }
            out.putString("web",js(a,"[document.title,document.body.innerText.slice(0,180),navigator.userAgent,typeof caches]"));
            if (!"true".equals(js(a,"Boolean(document.querySelector('button.primary'))"))) throw new Exception("App shell unavailable");
            js(a,"document.querySelector('button.primary').click()");
            for(int i=0;i<100;i++) {
                Thread.sleep(1000);
                String report=js(a,"[document.querySelector('[role=status]').innerText, ...Array.from(document.querySelectorAll('h2'),h=>h.innerText)]");
                out.putString("report",report);
                if(report!=null && report.contains("ms") && !report.contains("unavailable")) {
                    out.putString("result","VISION_INFERENCE_PASS");
                    finish(Activity.RESULT_OK,out); return;
                }
                if(report!=null && report.contains("Error"))break;
            }
            throw new Exception("Did not measure inference");
        }catch(Throwable t){out.putString("problem",t.toString());finish(Activity.RESULT_CANCELED,out);}
    }
}
