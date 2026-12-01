package com.controle.frota;

import android.app.AlarmManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import org.json.JSONObject;

@CapacitorPlugin(name = "FleetAlarm")
public class FleetAlarmPlugin extends Plugin {

    @PluginMethod
    public void scheduleBatch(PluginCall call) {
        Context context = getContext();
        FleetAlarmReceiver.ensureNotificationChannel(context);

        JSArray alarms = call.getArray("alarms");
        Integer clearRangeStart = call.getInt("clearRangeStart");
        Integer clearRangeEnd = call.getInt("clearRangeEnd");

        SharedPreferences prefs = context.getSharedPreferences(FleetAlarmReceiver.PREFS_NAME, Context.MODE_PRIVATE);
        SharedPreferences.Editor editor = prefs.edit();

        Set<Integer> incomingIds = new HashSet<>();
        int scheduledCount = 0;

        if (alarms != null) {
            for (int i = 0; i < alarms.length(); i++) {
                try {
                    JSONObject item = alarms.getJSONObject(i);
                    if (!item.has("id")) {
                        continue;
                    }
                    int id = item.getInt("id");
                    long triggerAtMillis = item.optLong("triggerAtMillis", 0L);
                    String repeatType = item.optString("repeatType", "none");

                    if (("weekly".equals(repeatType) || "monthly_day1".equals(repeatType) || "monthly_last_day".equals(repeatType))
                        && triggerAtMillis <= System.currentTimeMillis() + 5000L) {
                        triggerAtMillis = FleetAlarmReceiver.computeNextRecurringTrigger(item, System.currentTimeMillis());
                        item.put("triggerAtMillis", triggerAtMillis);
                    }

                    if (triggerAtMillis <= System.currentTimeMillis() + 1000L) {
                        continue;
                    }

                    incomingIds.add(id);
                    editor.putString(String.valueOf(id), item.toString());
                    FleetAlarmReceiver.scheduleAlarmInOs(context, id, triggerAtMillis);
                    scheduledCount++;
                } catch (Exception ignored) {
                }
            }
        }

        if (clearRangeStart != null && clearRangeEnd != null) {
            Map<String, ?> all = prefs.getAll();
            if (all != null) {
                for (String key : all.keySet()) {
                    try {
                        int existingId = Integer.parseInt(key);
                        if (existingId >= clearRangeStart && existingId <= clearRangeEnd && !incomingIds.contains(existingId)) {
                            FleetAlarmReceiver.cancelAlarmInOs(context, existingId);
                            editor.remove(key);
                        }
                    } catch (NumberFormatException ignored) {
                    }
                }
            }
        }

        editor.apply();

        boolean exactGranted = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            exactGranted = am == null || am.canScheduleExactAlarms();
        }

        JSObject ret = new JSObject();
        ret.put("scheduledCount", scheduledCount);
        ret.put("exactAlarmGranted", exactGranted);
        call.resolve(ret);
    }

    @PluginMethod
    public void cancelIds(PluginCall call) {
        Context context = getContext();
        JSArray ids = call.getArray("ids");
        SharedPreferences prefs = context.getSharedPreferences(FleetAlarmReceiver.PREFS_NAME, Context.MODE_PRIVATE);
        SharedPreferences.Editor editor = prefs.edit();

        if (ids != null) {
            for (int i = 0; i < ids.length(); i++) {
                try {
                    int id = ids.getInt(i);
                    FleetAlarmReceiver.cancelAlarmInOs(context, id);
                    editor.remove(String.valueOf(id));
                } catch (Exception ignored) {
                }
            }
        }

        editor.apply();
        call.resolve();
    }

    @PluginMethod
    public void cancelRange(PluginCall call) {
        Context context = getContext();
        Integer startId = call.getInt("startId");
        Integer endId = call.getInt("endId");
        if (startId == null || endId == null) {
            call.resolve();
            return;
        }

        SharedPreferences prefs = context.getSharedPreferences(FleetAlarmReceiver.PREFS_NAME, Context.MODE_PRIVATE);
        SharedPreferences.Editor editor = prefs.edit();
        Map<String, ?> all = prefs.getAll();
        if (all != null) {
            for (String key : all.keySet()) {
                try {
                    int id = Integer.parseInt(key);
                    if (id >= startId && id <= endId) {
                        FleetAlarmReceiver.cancelAlarmInOs(context, id);
                        editor.remove(key);
                    }
                } catch (NumberFormatException ignored) {
                }
            }
        }
        editor.apply();
        call.resolve();
    }

    @PluginMethod
    public void showNow(PluginCall call) {
        Context context = getContext();
        Integer idObj = call.getInt("id");
        int id = idObj != null ? idObj : (int) (System.currentTimeMillis() % 1000000L);
        String title = call.getString("title", "Gestão de Frota");
        String body = call.getString("body", "");

        FleetAlarmReceiver.postNotification(context, id, title, body);

        JSObject ret = new JSObject();
        ret.put("id", id);
        call.resolve(ret);
    }

    @PluginMethod
    public void getScheduledCount(PluginCall call) {
        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(FleetAlarmReceiver.PREFS_NAME, Context.MODE_PRIVATE);
        Map<String, ?> all = prefs.getAll();
        JSObject ret = new JSObject();
        ret.put("count", all != null ? all.size() : 0);
        call.resolve(ret);
    }
}
