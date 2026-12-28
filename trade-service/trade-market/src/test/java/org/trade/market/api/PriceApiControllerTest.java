package org.trade.market.api;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.core.tool.constant.BladeConstant;
import org.trade.market.conf.StaticCacheInfo;
import org.trade.market.job.BatchSavePriceCron;
import org.trade.market.repair.PriceArchiveReader;
import org.trade.market.service.TickArchiveService;
import org.trade.market.service.TickArchiveService.Action;
import org.trade.market.service.TickArchiveService.Mutation;
import org.trade.market.service.TickArchiveService.Snapshot;
import org.trade.market.service.TickArchiveService.Tick;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.concurrent.CompletableFuture;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mockStatic;
import static org.trade.market.service.TickArchiveService.HOUR;

class PriceApiControllerTest {
    private static final String SYMBOL = "TEST-EUR";
    private static final String LIVE = "61000,10,11,FEED,EUR.raw,60005,NORMAL";
    private static final Tick INPUT = new Tick("62000", "10.110000000000000001", "12", "11", "3", "33", "1");
    @TempDir Path root;
    private TickArchiveService service;
    private Path file;

    @BeforeEach
    void setup() throws IOException {
        service = new TickArchiveService(root.toString(), 4096);
        file = Files.createDirectory(root.resolve(SYMBOL)).resolve("price-" + SYMBOL + "-0.json");
        Files.writeString(file, "\"" + LIVE + "\"");
    }

    private Snapshot read() throws IOException {
        return service.read(SYMBOL, 0L, true);
    }

    private Mutation command(Snapshot snapshot, Action action, List<String> ids, List<Tick> ticks, String code) {
        return new Mutation(SYMBOL, 0L, HOUR, snapshot.revision(), snapshot.records().size(), action, ids, ticks, code);
    }

    @Test
    void onlyPlatformAdminsCanWriteConfiguredSymbols() throws Exception {
        var controller = new PriceApiController(service);
        var add = command(read(), Action.ADD, null, List.of(INPUT), null);
        try (var auth = mockStatic(AuthUtil.class)) {
            assertEquals(403, controller.mutate(add).getCode());
            auth.when(AuthUtil::getUserId).thenReturn(1L);
            auth.when(AuthUtil::getUserRole).thenReturn("admin");
            auth.when(AuthUtil::getTenantId).thenReturn("other");
            assertEquals(403, controller.mutate(add).getCode());
            auth.when(AuthUtil::getTenantId).thenReturn(BladeConstant.ADMIN_TENANT_ID);
            assertFalse(controller.mutate(add).isSuccess());
            StaticCacheInfo.tradeSymbolConfMap.put(SYMBOL, new Object());
            for (String role : List.of("client,admin", "ordinary,administrator", "notadmin")) {
                auth.when(AuthUtil::getUserRole).thenReturn(role);
                assertFalse(controller.ticks(SYMBOL, 0L).getData().canWrite());
                assertEquals(403, controller.mutate(add).getCode());
            }
            auth.when(AuthUtil::getUserRole).thenReturn("staff,admin");
            assertTrue(controller.ticks(SYMBOL, 0L).getData().canWrite());
            assertEquals(1, controller.mutate(add).getData());
            assertEquals("62000,10.110000000000000001,12,EXTERNAL_IMPORT,TEST-EUR,62000,NORMAL",
                controller.symbolPrice(SYMBOL, 0L).getData().get(1));
        } finally {
            StaticCacheInfo.tradeSymbolConfMap.remove(SYMBOL);
        }
    }

    @Test
    void addEditDeletePreserveDuplicateTimestampsMetadataAndKlineCompatibility() throws Exception {
        Files.writeString(file, "\"" + LIVE + "\",\"" + LIVE + "\"");
        var edit = command(read(), Action.EDIT, List.of("1"), List.of(INPUT), null);
        assertEquals(1, service.mutate(edit));
        assertEquals(List.of(LIVE, "62000,10.110000000000000001,12,FEED,EUR.raw,60005,NORMAL,11,3,33,1"), read().records());
        assertThrows(ServiceException.class, () -> service.mutate(edit));
        var bars = new PriceArchiveReader().read(file, 0L, HOUR, 4096, "FEED").bars();
        assertEquals("10.110000000000000001", bars.get(0).getClose().toPlainString());
        var add = command(read(), Action.ADD, null, List.of(INPUT), null);
        assertEquals(1, service.mutate(add));
        assertThrows(ServiceException.class, () -> service.mutate(add));
        assertEquals(2, service.mutate(command(read(), Action.DELETE, List.of("1", "2"), null, null)));
        assertEquals(List.of(LIVE), read().records());
    }

    @Test
    void wipeRequiresConfirmationAndDoesNotRemoveConcurrentAppendsOrAdjacentHour() throws Exception {
        Path next = file.resolveSibling("price-" + SYMBOL + "-" + HOUR + ".json");
        Files.writeString(next, "unrelated");
        Snapshot before = read();
        assertThrows(ServiceException.class, () -> service.mutate(command(before, Action.WIPE, null, null, "wrong")));
        String append = "66000,11,12,FEED,EUR.raw,65999,NORMAL";
        BatchSavePriceCron.addPriceMap(SYMBOL, 66000L, "\"" + append + "\"");
        var cron = new BatchSavePriceCron(root.toString());
        var concurrent = CompletableFuture.runAsync(cron::countMinKline);
        assertEquals(1, service.mutate(command(before, Action.WIPE, null, null, "XASD29SA")));
        concurrent.join();
        assertEquals(List.of(append), read().records());
        assertEquals("unrelated", Files.readString(next));
        assertEquals(1, service.mutate(command(read(), Action.WIPE, null, null, "XASD29SA")));
        assertEquals("", Files.readString(file));
    }

    @Test
    void importRejectsWholeInvalidBatchAndMalformedFiles() throws Exception {
        for (var invalid : List.of(
            new Tick("3600000", "1", "2", "1", "0", "0", "1"),
            new Tick("63000", "2", "1", "1", "0", "0", "1"),
            new Tick("63000", "1", "2", "1", "-1", "0", "1"),
            new Tick("63000", "1", "2", "1", "1", "0", "9"))) {
            assertThrows(ServiceException.class, () -> service.mutate(command(read(), Action.IMPORT, null, List.of(INPUT, invalid), null)));
            assertEquals(List.of(LIVE), read().records());
        }
        assertEquals(2, service.mutate(command(read(), Action.IMPORT, null, List.of(INPUT,
            new Tick("63000", "1", "2", "1", "1", "0", "1")), null)));
        assertEquals(3, read().records().size());
        var wipe = command(read(), Action.WIPE, null, null, "XASD29SA");
        Files.writeString(file, "\"truncated");
        assertThrows(IOException.class, () -> service.mutate(wipe));
        assertEquals("\"truncated", Files.readString(file));
    }

    @Test
    void createsNewHourFromJsonRequestAndRefusesOversizeReplacement() throws Exception {
        var snapshot = service.read("BTC:USD", HOUR, true);
        assertTrue(snapshot.records().isEmpty());
        String body = """
            {"symbol":"BTC:USD","startTime":3600000,"endTime":7200000,"action":"ADD",
             "loadedCount":0,"revision":"%s","ticks":[{"timestamp":"3600010","bid":"1.25",
             "ask":"1.30","last":"1.27","volume":"0","turnover":"0","direction":"2"}]}
            """.formatted(snapshot.revision());
        var add = new ObjectMapper().readValue(body, Mutation.class);
        assertEquals(1, service.mutate(add));
        assertEquals(List.of("3600010,1.25,1.30,EXTERNAL_IMPORT,BTC:USD,3600010,NORMAL,1.27,0,0,2"),
            new TickArchiveService(root.toString(), 4096).read("BTC:USD", HOUR, true).records());
        var limited = new TickArchiveService(root.toString(), 50);
        assertThrows(ServiceException.class, () -> limited.mutate(command(read(), Action.ADD, null, List.of(INPUT), null)));
        assertEquals(List.of(LIVE), read().records());
    }

    @Test
    void noUnboundedOrEscapingWrites() throws Exception {
        for (String symbol : List.of("../oops", "a/b", "..", "A\\B", "A,B", "A\n")) {
            assertThrows(ServiceException.class, () -> service.read(symbol, 0L, true));
        }
        assertThrows(ServiceException.class, () -> service.mutate(new Mutation(SYMBOL, 0L, HOUR * 2,
            read().revision(), 1, Action.WIPE, null, null, "XASD29SA")));
        assertThrows(ServiceException.class, () -> service.mutate(command(read(), Action.DELETE, List.of("1"), null, null)));
        Files.createSymbolicLink(root.resolve("LINK"), file.getParent());
        assertThrows(IOException.class, () -> service.read("LINK", 0L, true));
        assertEquals(List.of(LIVE), read().records());
    }
}
