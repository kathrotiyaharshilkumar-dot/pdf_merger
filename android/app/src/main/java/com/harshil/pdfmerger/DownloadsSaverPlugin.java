package com.harshil.pdfmerger;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

@CapacitorPlugin(name = "DownloadsSaver")
public class DownloadsSaverPlugin extends Plugin {

    @PluginMethod
    public void savePdf(PluginCall call) {
        String filename = call.getString("filename", "merged-document.pdf");
        String base64Data = call.getString("base64Data");

        if (base64Data == null || base64Data.isEmpty()) {
            call.reject("Missing PDF data");
            return;
        }

        if (!filename.toLowerCase().endsWith(".pdf")) {
            filename = filename + ".pdf";
        }
        String sanitizedFilename = filename.replaceAll("[\\\\/:*?\"<>|]", "_");

        try {
            byte[] pdfBytes = Base64.decode(base64Data, Base64.DEFAULT);

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentResolver resolver = getContext().getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, sanitizedFilename);
                values.put(MediaStore.Downloads.MIME_TYPE, "application/pdf");
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                values.put(MediaStore.Downloads.IS_PENDING, 1);

                Uri collection = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
                Uri itemUri = resolver.insert(collection, values);

                if (itemUri == null) {
                    call.reject("Failed to create entry in Phone Downloads");
                    return;
                }

                try (OutputStream out = resolver.openOutputStream(itemUri)) {
                    if (out == null) {
                        resolver.delete(itemUri, null, null);
                        call.reject("Failed to open output stream in Phone Downloads");
                        return;
                    }
                    out.write(pdfBytes);
                    out.flush();
                }

                values.clear();
                values.put(MediaStore.Downloads.IS_PENDING, 0);
                resolver.update(itemUri, values, null, null);

                JSObject result = new JSObject();
                result.put("uri", itemUri.toString());
                result.put("filename", sanitizedFilename);
                result.put("location", "Phone Downloads");
                call.resolve(result);
            } else {
                File downloadsDir = Environment.getExternalStoragePublicDirectory(
                    Environment.DIRECTORY_DOWNLOADS
                );
                if (!downloadsDir.exists()) {
                    downloadsDir.mkdirs();
                }

                File outFile = new File(downloadsDir, sanitizedFilename);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(pdfBytes);
                    fos.flush();
                }

                MediaScannerConnection.scanFile(
                    getContext(),
                    new String[] { outFile.getAbsolutePath() },
                    new String[] { "application/pdf" },
                    null
                );

                JSObject result = new JSObject();
                result.put("uri", Uri.fromFile(outFile).toString());
                result.put("filename", sanitizedFilename);
                result.put("location", "Phone Downloads");
                call.resolve(result);
            }
        } catch (Exception e) {
            call.reject("Failed to save PDF to Downloads: " + e.getMessage(), e);
        }
    }
}
