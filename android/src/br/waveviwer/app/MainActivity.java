package br.waveviwer.app;

/* Waveviwer para Android TV: uma casca simples que abre o servidor em tela cheia. Sem bibliotecas: so o Android.
   - 1a vez: tela com o endereco do servidor (fica guardado). O Tailscale precisa estar ligado no aparelho.
   - Setas e OK do controle chegam na pagina como teclas; Voltar pergunta a pagina o que fechar (window.__wvVoltar).
   - A tela so fica sempre acesa enquanto toca (a pagina avisa por WaveApp.acesa). Na TV, sair do app pausa a musica. */

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public class MainActivity extends Activity {
    static final String INICIO = "file:///android_asset/inicio.html";
    static final int ESCOLHER_ARQUIVO = 7;
    WebView web;
    SharedPreferences prefs;
    ValueCallback<Uri[]> arquivoCb;
    boolean naFrente = false;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        prefs = getSharedPreferences("waveviwer", MODE_PRIVATE);
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(23, 50, 77));
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        setContentView(web);
        telaCheia();

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);        // OK do controle remoto nem sempre conta como toque
        s.setAllowFileAccess(true);                          // so para a tela de endereco (inicio.html)
        s.setTextZoom(100);                                  // o tamanho de texto do sistema quebrava a pagina
        s.setUserAgentString(s.getUserAgentString() + " WaveviwerApp/1.0");
        CookieManager.getInstance().setAcceptCookie(true);
        web.addJavascriptInterface(new Ponte(), "WaveApp");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if ("file".equals(u.getScheme()) || mesmoServidor(u)) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException e) { /* sem app para abrir */ }
                return true;
            }
            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame() && !"file".equals(r.getUrl().getScheme())) v.loadUrl(INICIO + "?erro=1");      // servidor fora do ar ou Tailscale desligado
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {      // foto da playlist
                if (arquivoCb != null) arquivoCb.onReceiveValue(null);
                arquivoCb = cb;
                try { startActivityForResult(p.createIntent(), ESCOLHER_ARQUIVO); }
                catch (ActivityNotFoundException e) { arquivoCb = null; return false; }
                return true;
            }
        });
        web.requestFocus();
        abrir();
    }

    void abrir() {
        String url = prefs.getString("url", "");
        web.loadUrl(url.isEmpty() ? INICIO : url);
    }

    boolean mesmoServidor(Uri u) {
        Uri s = Uri.parse(prefs.getString("url", ""));
        return s.getHost() != null && s.getHost().equalsIgnoreCase(u.getHost()) && s.getPort() == u.getPort();
    }

    boolean ehTv() { return getPackageManager().hasSystemFeature("android.software.leanback"); }

    @SuppressWarnings("deprecation")
    void telaCheia() {
        if (!ehTv()) return;                                 // no celular as barras do sistema ficam
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    @Override public void onWindowFocusChanged(boolean f) { super.onWindowFocusChanged(f); if (f) telaCheia(); }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == ESCOLHER_ARQUIVO && arquivoCb != null) {
            arquivoCb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data));
            arquivoCb = null;
            return;
        }
        super.onActivityResult(req, res, data);
    }

    /* Teclas de musica do controle (play, pausa, proxima, anterior): a WebView nao entrega, entao vao por aqui */
    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        String t;
        switch (e.getKeyCode()) {
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE: case KeyEvent.KEYCODE_HEADSETHOOK: t = "MediaPlayPause"; break;
            case KeyEvent.KEYCODE_MEDIA_PLAY: t = "MediaPlay"; break;
            case KeyEvent.KEYCODE_MEDIA_PAUSE: case KeyEvent.KEYCODE_MEDIA_STOP: t = "MediaPause"; break;
            case KeyEvent.KEYCODE_MEDIA_NEXT: t = "MediaTrackNext"; break;
            case KeyEvent.KEYCODE_MEDIA_PREVIOUS: t = "MediaTrackPrevious"; break;
            default: return super.dispatchKeyEvent(e);
        }
        if (e.getAction() == KeyEvent.ACTION_DOWN && e.getRepeatCount() == 0) web.evaluateJavascript("window.__wvTecla&&__wvTecla('" + t + "')", null);
        return true;
    }

    /* Voltar: a pagina fecha o que estiver aberto; se nao tinha nada, o app sai para a tela inicial da TV */
    @Override
    public void onBackPressed() {
        web.evaluateJavascript("(function(){try{return window.__wvVoltar?String(window.__wvVoltar()):'nao'}catch(e){return 'nao'}})()", new ValueCallback<String>() {
            @Override public void onReceiveValue(String r) {
                if (r != null && r.contains("true")) return;
                if (web.getUrl() != null && web.getUrl().startsWith(INICIO) && !prefs.getString("url", "").isEmpty()) { abrir(); return; }
                moveTaskToBack(true);
            }
        });
    }

    @Override
    protected void onPause() {
        super.onPause();
        naFrente = false;
        CookieManager.getInstance().flush();
        if (!ehTv()) return;                                 // no celular a musica segue com o app no fundo
        web.evaluateJavascript("window.__wvPausar&&__wvPausar()", null);
        web.postDelayed(new Runnable() { @Override public void run() { if (!naFrente) web.onPause(); } }, 600);      // da tempo de pausar e guardar o lugar
    }

    @Override protected void onResume() { super.onResume(); naFrente = true; web.onResume(); telaCheia(); }

    /* o que a pagina pode pedir ao app (window.WaveApp) */
    class Ponte {
        @JavascriptInterface public String endereco() { return prefs.getString("url", ""); }
        @JavascriptInterface public String versao() { return "1.0"; }
        @JavascriptInterface public boolean tv() { return ehTv(); }
        @JavascriptInterface public void acesa(final boolean sim) {
            runOnUiThread(new Runnable() { @Override public void run() {
                if (sim) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } });
        }
        @JavascriptInterface public void salvar(String url) {
            String u = url == null ? "" : url.trim();
            while (u.endsWith("/")) u = u.substring(0, u.length() - 1);
            prefs.edit().putString("url", u + "/").apply();
            runOnUiThread(new Runnable() { @Override public void run() { web.clearHistory(); abrir(); } });
        }
        @JavascriptInterface public void trocar() { runOnUiThread(new Runnable() { @Override public void run() { web.loadUrl(INICIO + "?trocar=1"); } }); }
    }
}
