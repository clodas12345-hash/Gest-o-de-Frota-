package com.controle.frota;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;
import java.util.Calendar;
import org.json.JSONObject;

public class FleetAlarmReceiver extends BroadcastReceiver {

    public static final String PREFS_NAME = "FleetScheduledAlarms";
    public static final String CHANNEL_ID = "fleet_notifications_v2";
    public static final String EXTRA_ALARM_ID = "fleet_alarm_id";

    @Override
    public void onReceive(Context context, Intent intent) {
        PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        PowerManager.WakeLock wakeLock = null;
        if (pm != null) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "GestaoDeFrota:AlarmWakeLock");
            wakeLock.setReferenceCounted(false);
            wakeLock.acquire(10000L);
        }

        try {
            int alarmId = intent.getIntExtra(EXTRA_ALARM_ID, -1);
            if (alarmId == -1) {
                return;
            }

            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String rawJson = prefs.getString(String.valueOf(alarmId), null);
            if (rawJson == null || rawJson.isEmpty()) {
                return;
            }

            JSONObject obj = new JSONObject(rawJson);
            String title = obj.optString("title", "Gestão de Frota");
            String body = obj.optString("body", "");
            String repeatType = obj.optString("repeatType", "none");

            postNotification(context, alarmId, title, body);

            if ("weekly".equals(repeatType) || "monthly_day1".equals(repeatType) || "monthly_last_day".equals(repeatType)) {
                long nextTrigger = computeNextRecurringTrigger(obj, System.currentTimeMillis());
                if (nextTrigger > System.currentTimeMillis()) {
                    obj.put("triggerAtMillis", nextTrigger);
                    prefs.edit().putString(String.valueOf(alarmId), obj.toString()).apply();
                    scheduleAlarmInOs(context, alarmId, nextTrigger);
                }
            } else {
                prefs.edit().remove(String.valueOf(alarmId)).apply();
            }
        } catch (Exception e) {
            // Keep receiver resilient against malformed payloads
        } finally {
            if (wakeLock != null && wakeLock.isHeld()) {
                try {
                    wakeLock.release();
                } catch (Exception ignored) {
                }
            }
        }
    }

    public static void ensureNotificationChannel(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) {
                return;
            }
            NotificationChannel existing = nm.getNotificationChannel(CHANNEL_ID);
            if (existing != null) {
                return;
            }
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Alertas e Lembretes da Frota",
                NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("Notificações críticas de revisões, cobranças, pagamentos e vistorias");
            channel.enableLights(true);
            channel.setLightColor(Color.parseColor("#34d399"));
            channel.enableVibration(true);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            Uri soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            if (soundUri != null) {
                AudioAttributes attrs = new AudioAttributes.Builder()
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                    .build();
                channel.setSound(soundUri, attrs);
            }
            nm.createNotificationChannel(channel);
        }
    }

    public static void postNotification(Context context, int id, String title, String body) {
        ensureNotificationChannel(context);

        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) {
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && !nm.areNotificationsEnabled()) {
            return;
        }

        int smallIconResId = context.getResources().getIdentifier("ic_stat_icon", "drawable", context.getPackageName());
        if (smallIconResId == 0) {
            smallIconResId = context.getApplicationInfo().icon;
        }
        if (smallIconResId == 0) {
            smallIconResId = android.R.drawable.ic_dialog_info;
        }

        Intent launchIntent = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (launchIntent == null) {
            launchIntent = new Intent(context, MainActivity.class);
        }
        launchIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_NEW_TASK);

        PendingIntent contentIntent = PendingIntent.getActivity(
            context,
            id,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(smallIconResId)
            .setColor(Color.parseColor("#34d399"))
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setWhen(System.currentTimeMillis())
            .setShowWhen(true)
            .setContentIntent(contentIntent);

        try {
            nm.notify(id, builder.build());
        } catch (SecurityException ignored) {
        }
    }

    public static void scheduleAlarmInOs(Context context, int id, long triggerAtMillis) {
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) {
            return;
        }

        Intent intent = new Intent(context, FleetAlarmReceiver.class);
        intent.setData(Uri.parse("fleet://alarm/" + id));
        intent.putExtra(EXTRA_ALARM_ID, id);

        PendingIntent pendingIntent = PendingIntent.getBroadcast(
            context,
            id,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        alarmManager.cancel(pendingIntent);

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                if (alarmManager.canScheduleExactAlarms()) {
                    alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent);
                } else {
                    alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent);
                }
            } else {
                alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent);
            }
        } catch (SecurityException se) {
            try {
                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent);
            } catch (Exception ignored) {
            }
        }
    }

    public static void cancelAlarmInOs(Context context, int id) {
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) {
            return;
        }

        Intent intent = new Intent(context, FleetAlarmReceiver.class);
        intent.setData(Uri.parse("fleet://alarm/" + id));
        intent.putExtra(EXTRA_ALARM_ID, id);

        PendingIntent existing = PendingIntent.getBroadcast(
            context,
            id,
            intent,
            PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
        );
        if (existing != null) {
            alarmManager.cancel(existing);
            existing.cancel();
        }
    }

    public static long computeNextRecurringTrigger(JSONObject obj, long fromMillis) {
        String repeatType = obj.optString("repeatType", "none");
        int hour = obj.optInt("hour", 9);
        int minute = obj.optInt("minute", 0);

        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(fromMillis);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);

        if ("weekly".equals(repeatType)) {
            int targetDayOfWeek = obj.optInt("dayOfWeek", Calendar.FRIDAY);
            cal.set(Calendar.HOUR_OF_DAY, hour);
            cal.set(Calendar.MINUTE, minute);
            int currentDow = cal.get(Calendar.DAY_OF_WEEK);
            int daysUntil = (targetDayOfWeek - currentDow + 7) % 7;
            cal.add(Calendar.DAY_OF_YEAR, daysUntil);
            if (cal.getTimeInMillis() <= fromMillis + 5000L) {
                cal.add(Calendar.DAY_OF_YEAR, 7);
            }
            return cal.getTimeInMillis();
        }

        if ("monthly_day1".equals(repeatType)) {
            cal.set(Calendar.DAY_OF_MONTH, 1);
            cal.set(Calendar.HOUR_OF_DAY, hour);
            cal.set(Calendar.MINUTE, minute);
            if (cal.getTimeInMillis() <= fromMillis + 5000L) {
                cal.add(Calendar.MONTH, 1);
                cal.set(Calendar.DAY_OF_MONTH, 1);
            }
            return cal.getTimeInMillis();
        }

        if ("monthly_last_day".equals(repeatType)) {
            int lastDay = cal.getActualMaximum(Calendar.DAY_OF_MONTH);
            cal.set(Calendar.DAY_OF_MONTH, lastDay);
            cal.set(Calendar.HOUR_OF_DAY, hour);
            cal.set(Calendar.MINUTE, minute);
            if (cal.getTimeInMillis() <= fromMillis + 5000L) {
                cal.set(Calendar.DAY_OF_MONTH, 1);
                cal.add(Calendar.MONTH, 1);
                cal.set(Calendar.DAY_OF_MONTH, cal.getActualMaximum(Calendar.DAY_OF_MONTH));
            }
            return cal.getTimeInMillis();
        }

        return obj.optLong("triggerAtMillis", 0L);
    }
}
