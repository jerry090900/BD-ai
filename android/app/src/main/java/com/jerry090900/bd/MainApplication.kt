package com.jerry090900.bd

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.common.JavascriptException
import com.facebook.react.common.assets.ReactFontManager
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import com.jerry090900.bd.crash.JsCrashFrames
import com.jerry090900.bd.download.DownloadManagerPackage
import com.jerry090900.bd.localdream.LocalDreamPackage
import com.jerry090900.bd.pdf.PDFExtractorPackage
import com.jerry090900.bd.litert.LiteRTPackage
import com.jerry090900.bd.devicememory.DeviceMemoryPackage
import com.jerry090900.bd.problemreport.ProblemReportPackage
import com.jerry090900.bd.mediashare.MediaSharePackage
import com.jerry090900.bd.clipboard.SyncClipboardPackage
import com.jerry090900.bd.scribe.ScribeEntryPackage
import com.jerry090900.bd.directory.SyncDirectorySourcePackage
import com.jerry090900.bd.downloads.SyncDownloadsPackage
import com.jerry090900.bd.sync.BlobChannelPackage
import com.jerry090900.bd.screenshot.SyncScreenshotPackage
import com.jerry090900.bd.sync.MeshResidencyPackage
import com.jerry090900.bd.enginepack.EnginePackBoot
import com.jerry090900.bd.enginepack.EnginePackPackage

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          // Packages that cannot be autolinked yet can be added manually here, for example:
          add(DownloadManagerPackage())
          add(LocalDreamPackage())
          add(com.jerry090900.bd.video.VideoGenerationPackage())
          add(PDFExtractorPackage())
          add(LiteRTPackage())
          add(DeviceMemoryPackage())
          add(com.jerry090900.bd.hardwarekeyboard.HardwareKeyboardPackage())
          add(ProblemReportPackage())
          add(MediaSharePackage())
          add(SyncClipboardPackage())
          add(ScribeEntryPackage())
          add(SyncDirectorySourcePackage())
          add(MeshResidencyPackage())
          add(SyncScreenshotPackage())
          add(SyncDownloadsPackage())
          add(BlobChannelPackage())
          add(EnginePackPackage())
          add(com.jerry090900.bd.bundledmodel.BundledModelPackage())
          add(com.jerry090900.bd.reinstall.ReinstallStorePackage())
          add(com.jerry090900.bd.tts.BdTtsPackage())
          add(com.jerry090900.bd.keepalive.GenerationKeepAlivePackage())
        },
      // A fatal JS error still crashes the app, as React Native's default does, but with its JS
      // stack as frames so Play Console can show and group it.
      exceptionHandler = { error ->
        throw if (error is JavascriptException) JsCrashFrames.withJsFrames(error) else error
      },
    )
  }

  override fun onCreate() {
    super.onCreate()
    // Before React Native: llama.rn reads the engine-pack folder when it first loads its libraries.
    EnginePackBoot.apply(this)
    // The brand faces as font families, so fontFamily "Geist" + fontWeight picks the right file, as on iOS.
    ReactFontManager.getInstance().addCustomFont(this, "Geist", R.font.geist)
    ReactFontManager.getInstance().addCustomFont(this, "Geist Mono", R.font.geist_mono)
    loadReactNative(this)
  }
}
