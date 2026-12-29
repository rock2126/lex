package org.trade.core.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springblade.core.log.exception.ServiceException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class WeeklyScheduleService {
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    private boolean installed;

    @jakarta.annotation.PostConstruct
    void checkSchema() {
        installed = Integer.valueOf(1).equals(jdbc.queryForObject(
            "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = SCHEMA() AND table_name = 'trade_weekly_schedule'", Integer.class));
    }

    public record Session(String start, String end) {}

    public record Schedule(String timeZone, Map<String, List<Session>> days) {
        public boolean allows(Instant now) {
            var local = now.atZone(ZoneId.of(timeZone));
            int current = local.getHour() * 60 + local.getMinute();
            var hours = days.get(local.getDayOfWeek().name().toLowerCase(Locale.ROOT));
            return hours.stream().anyMatch(s -> minute(s.start()) <= current && current < minute(s.end()));
        }

        public void validate(String daily) {
            int init = minute(daily);
            if (init >= 1440 || days == null || days.size() != 7 || timeZone == null ||
                !timeZone.matches("GMT[+-](?:[0-9]|1[0-4])") || ZoneId.of(timeZone).getRules().getOffset(Instant.EPOCH).getTotalSeconds() < -43200) {
                throw new ServiceException("初始化时间、时区或每周时段无效");
            }
            boolean partial = false;
            for (DayOfWeek day : DayOfWeek.values()) {
                var hours = days.get(day.name().toLowerCase(Locale.ROOT));
                if (hours == null || hours.isEmpty()) throw new ServiceException("每日必须配置工作时段");
                int previous = 0;
                for (Session s : hours) {
                    if (s == null) throw new ServiceException("工作时段不能为空");
                    int start = minute(s.start()), end = minute(s.end());
                    if (hours.size() == 1 && start == 0 && (end == 0 || end == 1440)) continue;
                    if (start < previous || start >= end) throw new ServiceException("工作时段重叠或范围无效");
                    if (start < init && init < end) throw new ServiceException("初始化时间与工作时段重叠");
                    previous = end;
                    partial = true;
                }
            }
            if (!partial && init != 0) throw new ServiceException("全天交易或休市时仅支持零点初始化");
        }

        private static int minute(String text) {
            if ("24:00".equals(text)) return 1440;
            if (text == null || !text.matches("(?:[01][0-9]|2[0-3]):[0-5][0-9]")) throw new ServiceException("时间格式无效");
            return Integer.parseInt(text.substring(0, 2)) * 60 + Integer.parseInt(text.substring(3));
        }
    }

    public Schedule load(String tenant) {
        if (!installed) return null;
        return lookup("SELECT time_zone,sessions FROM trade_weekly_schedule WHERE tenant_id=?", tenant);
    }

    public Schedule forClient(Long clientId) {
        if (!installed) return null;
        if (clientId == null) throw new ServiceException("交易客户不能为空");
        return lookup("SELECT w.time_zone,w.sessions FROM trade_weekly_schedule w JOIN blade_user u ON u.tenant_id=w.tenant_id WHERE u.id=?", clientId);
    }

    private Schedule lookup(String sql, Object key) {
        return jdbc.query(sql, (rs, i) -> {
            try {
                return new Schedule(rs.getString(1), json.readValue(rs.getString(2), new TypeReference<Map<String,List<Session>>>() {}));
            } catch (java.io.IOException ex) {
                throw new ServiceException("无法读取工作时段");
            }
        }, key).stream().findFirst().orElse(null);
    }

    public void save(String tenant, Schedule schedule, String daily) {
        if (!installed) throw new ServiceException("请先完成每周工作时段数据库迁移并重启交易服务");
        schedule.validate(daily);
        jdbc.update("INSERT INTO trade_weekly_schedule (tenant_id,time_zone,sessions) VALUES(?,?,?) " +
            "ON DUPLICATE KEY UPDATE time_zone=VALUES(time_zone), sessions=VALUES(sessions)",
            tenant, schedule.timeZone(), org.trade.core.parity.service.ParityJsonSupport.toJson(schedule.days()));
    }
}
