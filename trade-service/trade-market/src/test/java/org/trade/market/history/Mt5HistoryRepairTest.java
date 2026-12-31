package org.trade.market.history;
import org.junit.jupiter.api.Test;
import org.trade.market.mapper.KlineHistoryMapper;
import org.trade.market.service.impl.KlineWriter;
import java.time.Instant;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class Mt5HistoryRepairTest {
    @Test void fixedWindowsAdvanceAcrossSparseOrEmptyBarsAndDirectionsAreIndependent() throws Exception {
        var properties=new Mt5HistoryProperties();properties.setWindowMinutes(5);
        var route=Mt5HistorySourceTest.route();
        var source=mock(Mt5HistorySource.class);var mapper=mock(KlineHistoryMapper.class);var writer=mock(KlineWriter.class);
        var progress=new HistoryProgress(); progress.setStartTime(route.start());progress.setSourceIdentity("id");
        progress.setAnchor(route.start()+600000);progress.setBackwardCursor(progress.getAnchor());progress.setForwardCursor(progress.getAnchor());
        when(mapper.progress("TEST")).thenReturn(progress);
        when(source.fetch(eq(route),eq(progress.getAnchor()),eq(progress.getAnchor()+300000),anyInt()))
            .thenThrow(new java.util.concurrent.TimeoutException());
        var empty=new Mt5HistorySource.Result(progress.getAnchor()-300000,progress.getAnchor(),"id",List.of());
        when(source.fetch(eq(route),eq(empty.from()),eq(empty.to()),anyInt())).thenReturn(empty);
        var job=new Mt5HistoryRepair(properties,source,mapper,writer);
        job.runDirection(route,"id",true,progress.getAnchor()+900000);
        job.runDirection(route,"id",false,progress.getAnchor()+900000);
        verify(writer,times(1)).writeHistory(route,empty,false);
        verify(mapper,never()).advance(anyString(),anyString(),anyBoolean(),anyLong(),anyLong());
    }
    @Test void changedSourceCannotReuseExistingProgress() throws Exception {
        var source=mock(Mt5HistorySource.class);var mapper=mock(KlineHistoryMapper.class);var writer=mock(KlineWriter.class);
        var progress=new HistoryProgress();progress.setSourceIdentity("old");
        when(mapper.progress("TEST")).thenReturn(progress);
        new Mt5HistoryRepair(new Mt5HistoryProperties(),source,mapper,writer)
            .runDirection(Mt5HistorySourceTest.route(),"new",true,1000000);
        verifyNoInteractions(source,writer);
    }
    @Test void serverStatusErrorBacksOffWithoutAdvancingProgress() throws Exception {
        var properties=new Mt5HistoryProperties();properties.setWindowMinutes(5);
        var route=Mt5HistorySourceTest.route();
        var source=mock(Mt5HistorySource.class);var mapper=mock(KlineHistoryMapper.class);var writer=mock(KlineWriter.class);
        var progress=new HistoryProgress();progress.setStartTime(route.start());progress.setSourceIdentity("id");
        progress.setAnchor(route.start()+600000);progress.setBackwardCursor(progress.getAnchor());progress.setForwardCursor(progress.getAnchor());
        when(mapper.progress("TEST")).thenReturn(progress);
        when(source.fetch(eq(route),eq(progress.getAnchor()),eq(progress.getAnchor()+300000),anyInt()))
            .thenThrow(new IllegalStateException("HISTORY_SERVER_STATUS_1"));
        var job=new Mt5HistoryRepair(properties,source,mapper,writer);
        job.runDirection(route,"id",true,progress.getAnchor()+900000);
        job.runDirection(route,"id",true,progress.getAnchor()+900000);
        verify(source,times(1)).fetch(eq(route),eq(progress.getAnchor()),eq(progress.getAnchor()+300000),anyInt());
        verifyNoInteractions(writer);
        verify(mapper,never()).advance(anyString(),anyString(),anyBoolean(),anyLong(),anyLong());
    }

    @Test void backwardCursorSplitsAroundNewYorkClose20261101FallbackAndAdvancesPastAmbiguousOverlap() throws Exception {
        var properties = new Mt5HistoryProperties();
        properties.setWindowMinutes(500);
        var route = Mt5HistorySourceTest.route();
        route.setSymbol("BTC");
        route.setFrom("2024-11-30T00:00:00Z");
        route.setTimestampZone("Broker/NewYorkClose");
        route.setCalendarZone("Broker/NewYorkClose");

        long initialCursor = 1793540400000L; // 2026-11-01T13:40:00Z (exact production deadlock cursor)
        long overlapEnd = Instant.parse("2026-11-01T07:00:00Z").toEpochMilli();   // 1793516400000
        long overlapStart = Instant.parse("2026-11-01T05:00:00Z").toEpochMilli(); // 1793509200000
        long dayStart = Instant.parse("2026-10-31T21:00:00Z").toEpochMilli();
        long end = Instant.parse("2026-12-30T16:00:00Z").toEpochMilli();

        var source = mock(Mt5HistorySource.class);
        var mapper = mock(KlineHistoryMapper.class);
        var writer = mock(KlineWriter.class);

        var progress = new HistoryProgress();
        progress.setStartTime(route.start());
        progress.setSourceIdentity("id");
        progress.setAnchor(end);
        progress.setForwardCursor(end);
        progress.setBackwardCursor(initialCursor);
        when(mapper.progress("BTC")).thenReturn(progress);

        var afterOverlap = new Mt5HistorySource.Result(overlapEnd, initialCursor, "id", List.of());
        var beforeOverlap = new Mt5HistorySource.Result(dayStart, overlapStart, "id", List.of());
        when(source.fetch(eq(route), eq(overlapEnd), eq(initialCursor), anyInt())).thenReturn(afterOverlap);
        when(source.fetch(eq(route), eq(overlapStart), eq(overlapEnd), anyInt()))
            .thenThrow(new IllegalArgumentException("AMBIGUOUS_HISTORY_TIMESTAMP"));
        when(source.fetch(eq(route), eq(dayStart), eq(overlapStart), anyInt())).thenReturn(beforeOverlap);

        doAnswer(inv -> {
            Mt5HistorySource.Result res = inv.getArgument(1);
            progress.setBackwardCursor(res.from());
            return null;
        }).when(writer).writeHistory(eq(route), any(Mt5HistorySource.Result.class), eq(false));

        var job = new Mt5HistoryRepair(properties, source, mapper, writer);

        // 1) Splits at overlapEnd: fetches [07:00Z, 13:40Z) instead of colliding with 05:20Z..07:00Z
        job.runDirection(route, "id", false, end);
        assertEquals(overlapEnd, progress.getBackwardCursor());

        // 2) Fetches isolated overlap [05:00Z, 07:00Z): AMBIGUOUS_HISTORY_TIMESTAMP skips & advances to 05:00Z
        job.runDirection(route, "id", false, end);
        assertEquals(overlapStart, progress.getBackwardCursor());

        // 3) Continues seamlessly prior to 2026-11-01 overlap: fetches [2026-10-31T21:00:00Z, 05:00Z)
        job.runDirection(route, "id", false, end);
        assertEquals(dayStart, progress.getBackwardCursor());

        verify(source).fetch(eq(route), eq(overlapEnd), eq(initialCursor), anyInt());
        verify(source).fetch(eq(route), eq(overlapStart), eq(overlapEnd), anyInt());
        verify(source).fetch(eq(route), eq(dayStart), eq(overlapStart), anyInt());
        verify(writer).writeHistory(eq(route), eq(new Mt5HistorySource.Result(overlapStart, overlapEnd, "id", List.of())), eq(false));
    }

    @Test void forwardCursorSplitsAroundFallbackOverlapAndNonOverlapAmbiguityStillBacksOff() throws Exception {
        var properties = new Mt5HistoryProperties();
        properties.setWindowMinutes(500);
        var route = Mt5HistorySourceTest.route();
        route.setSymbol("ETH");
        route.setFrom("2026-10-31T21:00:00Z");
        route.setTimestampZone("Broker/NewYorkClose");
        route.setCalendarZone("Broker/NewYorkClose");

        long dayStart = Instant.parse("2026-10-31T21:00:00Z").toEpochMilli();
        long overlapStart = Instant.parse("2026-11-01T05:00:00Z").toEpochMilli();
        long overlapEnd = Instant.parse("2026-11-01T07:00:00Z").toEpochMilli();
        long end = Instant.parse("2026-11-01T12:00:00Z").toEpochMilli();

        var source = mock(Mt5HistorySource.class);
        var mapper = mock(KlineHistoryMapper.class);
        var writer = mock(KlineWriter.class);

        var progress = new HistoryProgress();
        progress.setStartTime(route.start());
        progress.setSourceIdentity("id");
        progress.setAnchor(dayStart);
        progress.setBackwardCursor(dayStart);
        progress.setForwardCursor(dayStart);
        when(mapper.progress("ETH")).thenReturn(progress);

        // First window [21:00Z, 05:00Z) is outside overlap: an unexpected AMBIGUOUS error must NOT advance cursor
        when(source.fetch(eq(route), eq(dayStart), eq(overlapStart), anyInt()))
            .thenThrow(new IllegalArgumentException("AMBIGUOUS_HISTORY_TIMESTAMP"));

        var job = new Mt5HistoryRepair(properties, source, mapper, writer);
        job.runDirection(route, "id", true, end);
        assertEquals(dayStart, progress.getForwardCursor());
        verifyNoInteractions(writer);

        // Once cursor is at overlapStart with end >= overlapEnd, collapsed overlap advances forward to overlapEnd
        progress.setForwardCursor(overlapStart);
        when(source.fetch(eq(route), eq(overlapStart), eq(overlapEnd), anyInt()))
            .thenThrow(new IllegalArgumentException("AMBIGUOUS_HISTORY_TIMESTAMP"));
        doAnswer(inv -> {
            Mt5HistorySource.Result res = inv.getArgument(1);
            progress.setForwardCursor(res.to());
            return null;
        }).when(writer).writeHistory(eq(route), any(Mt5HistorySource.Result.class), eq(true));

        job.runDirection(route, "id", true, end);
        assertEquals(overlapEnd, progress.getForwardCursor());
        verify(writer).writeHistory(eq(route), eq(new Mt5HistorySource.Result(overlapStart, overlapEnd, "id", List.of())), eq(true));
    }
}
