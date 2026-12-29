package org.trade.core.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springblade.core.log.exception.ServiceException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.trade.core.service.WeeklyScheduleService.Schedule;
import org.trade.core.service.WeeklyScheduleService.Session;

import java.time.DayOfWeek;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import static org.junit.jupiter.api.Assertions.*;

class WeeklyScheduleTest {
    @Test void persistedTenantHoursUseServerZoneAndHalfOpenIntervals() {
        var db = new JdbcTemplate(new DriverManagerDataSource("jdbc:h2:mem:hours;MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1","sa",""));
        db.execute("CREATE TABLE trade_weekly_schedule(tenant_id varchar PRIMARY KEY,time_zone varchar,sessions varchar)");
        var service = new WeeklyScheduleService(db,new ObjectMapper());
        db.execute("CREATE TABLE blade_user(id BIGINT, tenant_id varchar)");
        db.execute("INSERT INTO blade_user VALUES(1,'test'),(2,'other')");
        service.checkSchema();
        var days = new HashMap<String,List<Session>>();
        for (DayOfWeek day : DayOfWeek.values()) days.put(day.name().toLowerCase(Locale.ROOT),List.of(new Session("00:00","00:00")));
        days.put("monday",List.of(new Session("09:00","12:00"),new Session("13:00","17:00")));
        var schedule = new Schedule("GMT+8",days);
        service.save("test",schedule,"12:00");
        var stored=service.load("test");
        assertEquals(stored, service.forClient(1L));
        assertNull(service.forClient(2L));
        assertTrue(stored.allows(Instant.parse("2026-12-28T01:00:00Z")));
        assertFalse(stored.allows(Instant.parse("2026-12-28T04:00:00Z")));
        assertFalse(stored.allows(Instant.parse("2026-12-29T01:00:00Z")));
        assertNull(service.load("other"));
        assertThrows(ServiceException.class,()->service.save("test",schedule,"09:01"));
        days.put("monday",List.of(new Session("09:00","12:00"),new Session("11:30","14:00")));
        assertThrows(ServiceException.class,()->service.save("test",schedule,"00:00"));
        assertEquals(stored,service.load("test"));
    }
}
