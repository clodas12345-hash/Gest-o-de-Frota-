package com.controle.frota;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.UserManager;
import java.util.Map;
import org.json.JSONObject;

public class FleetBootReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            UserManager um = (UserManager) context.getSystemService(Context.USER_SERVICE);
            if (um != null && !um.isUserUnlocked()) {
                return;
            }
        }

        SharedPreferences prefs = context.getSharedPreferences(FleetAlarmReceiver.PREFS_NAME, Context.MODE_PRIVATE);
        Map<String, ?> all = prefs.getAll();
        if (all == null || all.isEmpty()) {
            return;
        }

        SharedPreferences.Editor editor = prefs.edit();
        long now = System.currentTimeMillis();

        for (Map.Entry<String, ?> entry : all.entrySet()) {
            String key = entry.getKey();
            Object val = entry.getValue();
            if (!(val instanceof String)) {
                continue;
            }
            try {
                int alarmId = Integer.parseInt(key);
                JSONObject obj = new JSONObject((String) val);
                String title = obj.optString("title", "Gestão de Frota");
                String body = obj.optString("body", "");
                String repeatType = obj.optString("repeatType", "none");
                long triggerAt = obj.optLong("triggerAtMillis", 0L);

                if (triggerAt > now + 1000L) {
                    FleetAlarmReceiver.scheduleAlarmInOs(context, alarmId, triggerAt);
                } else if ("weekly".equals(repeatType) || "monthly_day1".equals(repeatType) || "monthly_last_day".equals(repeatType)) {
                    if (triggerAt > 0L && (now - triggerAt) <= 12L * 3600L * 1000L) {
                        FleetAlarmReceiver.postNotification(context, alarmId, title, body);
                    }
                    long nextTrigger = FleetAlarmReceiver.computeNextRecurringTrigger(obj, now);
                    obj.put("triggerAtMillis", nextTrigger);
                    editor.putString(key, obj.toString());
                    FleetAlarmReceiver.scheduleAlarmInOs(context, alarmId, nextTrigger);
                } else {
                    if (triggerAt > 0L && (now - triggerAt) <= 48L * 3600L * 1000L) {
                        FleetAlarmReceiver.postNotification(context, alarmId, title, body);
                    }
                    editor.remove(key);
                }
            } catch (Exception e) {
                editor.remove(key);
            }
        }

        editor.apply();
    }
}
