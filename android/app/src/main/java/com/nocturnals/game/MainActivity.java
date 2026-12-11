package com.nocturnals.game;
import android.app.Activity;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;
import android.webkit.*;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.util.Collections;
import java.util.Locale;
import org.json.JSONObject;

public class MainActivity extends Activity {
 private TextToSpeech narration;
 private boolean voiceReady=false;
 @Override public void onCreate(Bundle state){
  super.onCreate(state);
  WebView view=new WebView(this);
  WebViewAssetLoader loader=new WebViewAssetLoader.Builder().addPathHandler("/assets/",new WebViewAssetLoader.AssetsPathHandler(this)).build();
  view.getSettings().setJavaScriptEnabled(true);
  view.getSettings().setDomStorageEnabled(true);
  view.getSettings().setAllowFileAccess(false);
  view.getSettings().setAllowContentAccess(false);
  view.setWebViewClient(new WebViewClient(){
   @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){return loader.shouldInterceptRequest(r.getUrl());}
   @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return !"https".equals(r.getUrl().getScheme())||!"appassets.androidplatform.net".equals(r.getUrl().getHost());}
  });
  narration=new TextToSpeech(this,status->runOnUiThread(()->{
   if(status!=TextToSpeech.SUCCESS||narration==null)return;
   if(narration.getVoices()==null)return;
   for(Voice voice:narration.getVoices()){
    if(!voice.isNetworkConnectionRequired()&&Locale.ENGLISH.getLanguage().equals(voice.getLocale().getLanguage())){
     if(narration.setVoice(voice)==TextToSpeech.SUCCESS){voiceReady=true;break;}
    }
   }
   narration.setSpeechRate(.92f);narration.setPitch(.94f);
  }));
  if(WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)){
   WebViewCompat.addWebMessageListener(view,"NocturnalsAcademyVoice",Collections.singleton("https://appassets.androidplatform.net"),(v,message,origin,mainFrame,reply)->{
    if(!mainFrame)return;
    try{
     String raw=message.getData();if(raw==null||raw.length()>2200)return;
     JSONObject data=new JSONObject(raw);String type=data.optString("type");
     if("stop".equals(type)){if(narration!=null)narration.stop();return;}
     if(!"speak".equals(type))return;
     String text=data.optString("text").trim();if(text.isEmpty()||text.length()>800)return;
     if(!voiceReady||narration==null){reply.postMessage("Local English voice unavailable · use the written guide or install a voice.");return;}
     int result=narration.speak(text,TextToSpeech.QUEUE_FLUSH,null,"academy-lesson");
     reply.postMessage(result==TextToSpeech.SUCCESS?"Voice on · replay any time.":"Voice unavailable · use the written guide.");
    }catch(Exception ignored){reply.postMessage("Voice unavailable · use the written guide.");}
   });
  }
  setContentView(view);
  view.loadUrl("https://appassets.androidplatform.net/assets/index.html");
 }
 @Override protected void onPause(){if(narration!=null)narration.stop();super.onPause();}
 @Override protected void onDestroy(){voiceReady=false;if(narration!=null){narration.stop();narration.shutdown();narration=null;}super.onDestroy();}
}
