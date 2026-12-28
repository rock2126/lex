package org.trade.market.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springblade.core.log.exception.ServiceException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.trade.market.job.PriceArchiveFiles;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

@Service
public class TickArchiveService {
    public static final long HOUR = 3_600_000L;
    private static final Pattern SYMBOL = Pattern.compile("[\\p{L}\\p{N}_#.-][\\p{L}\\p{N}_#.:+ -]{0,63}");
    private static final Pattern DECIMAL = Pattern.compile("[0-9]{1,20}(?:\\.[0-9]{1,18})?");
    private static final ObjectMapper JSON = new ObjectMapper().enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS);
    private final Path root;
    private final int maxBytes;

    public TickArchiveService(@Value("${market.kline.price-root:/price}") String root,
                              @Value("${market.kline.repair.max-file-bytes:67108864}") int maxBytes) {
        this.root = Path.of(root).toAbsolutePath().normalize();
        if (maxBytes < 1 || maxBytes == Integer.MAX_VALUE) throw new IllegalArgumentException("INVALID_ARCHIVE_LIMIT");
        this.maxBytes = maxBytes;
    }

    public enum Action { ADD, EDIT, DELETE, WIPE, IMPORT }
    public record Tick(String timestamp, String bid, String ask, String last, String volume, String turnover,
                       String direction) {}
    public record Mutation(String symbol, Long startTime, Long endTime, String revision, Integer loadedCount,
                           Action action, List<String> ids, List<Tick> ticks, String verifyCode) {}
    public record Snapshot(List<String> records, String revision, boolean canWrite) {}

    public Snapshot read(String symbol, Long queryTime, boolean canWrite) throws IOException {
        validateScope(symbol, queryTime);
        long hour = queryTime - queryTime % HOUR;
        List<String> rows = load(PriceArchiveFiles.file(root, symbol, hour), hour);
        return new Snapshot(rows, revision(symbol, hour, rows), canWrite);
    }

    public int mutate(Mutation request) throws IOException {
        validateScope(request.symbol(), request.startTime());
        long hour = request.startTime();
        if (hour % HOUR != 0 || request.endTime() == null || request.endTime() != hour + HOUR
            || request.action() == null || request.loadedCount() == null || request.loadedCount() < 0
            || request.revision() == null) throw new ServiceException("请选择完整的单小时归档并重新查询");
        return PriceArchiveFiles.write(root, request.symbol(), hour, file -> {
            List<String> rows = load(file, hour);
            int count = request.loadedCount();
            if (count > rows.size() || !request.revision().equals(revision(request.symbol(), hour, rows.subList(0, count)))) {
                throw new ServiceException("Tick 归档已变化，请重新查询后再操作");
            }
            int changed = apply(request, rows);
            replace(file, rows);
            return changed;
        });
    }

    private static int apply(Mutation request, List<String> rows) {
        List<Tick> ticks = request.ticks() == null ? List.of() : request.ticks();
        List<String> ids = request.ids() == null ? List.of() : request.ids();
        int count = request.loadedCount();
        boolean valid = switch (request.action()) {
            case ADD -> ids.isEmpty() && ticks.size() == 1;
            case IMPORT -> ids.isEmpty() && !ticks.isEmpty() && ticks.size() <= 5000;
            case EDIT -> ids.size() == 1 && ticks.size() == 1;
            case DELETE -> !ids.isEmpty() && ids.size() <= count && ticks.isEmpty();
            case WIPE -> count > 0 && ids.isEmpty() && ticks.isEmpty() && "XASD29SA".equals(request.verifyCode());
        };
        if (!valid) throw new ServiceException("Tick 操作参数、导入数量或清空校验码错误");
        Set<Integer> selected = new HashSet<>();
        for (String id : ids) {
            if (id == null || !id.matches("[0-9]{1,9}") || Integer.parseInt(id) >= count || !selected.add(Integer.valueOf(id))) {
                throw new ServiceException("请选择有效的 Tick 记录");
            }
        }
        return switch (request.action()) {
            case WIPE -> {
                rows.subList(0, count).clear();
                yield count;
            }
            case DELETE -> {
                int kept = 0;
                for (int index = 0; index < rows.size(); index++) {
                    if (!selected.contains(index)) rows.set(kept++, rows.get(index));
                }
                rows.subList(kept, rows.size()).clear();
                yield selected.size();
            }
            case EDIT -> {
                int index = selected.iterator().next();
                rows.set(index, encode(request, ticks.get(0), rows.get(index).split(",", -1)));
                yield 1;
            }
            case ADD, IMPORT -> {
                Set<String> known = new HashSet<>(rows);
                for (Tick tick : ticks) {
                    String row = encode(request, tick, null);
                    if (!known.add(row)) throw new ServiceException("存在重复 Tick，未写入本批数据");
                    rows.add(row);
                }
                yield ticks.size();
            }
        };
    }

    private static String encode(Mutation request, Tick tick, String[] original) {
        if (tick == null || tick.timestamp() == null || !tick.timestamp().matches("[0-9]{1,13}")) {
            throw new ServiceException("Tick 时间须为毫秒时间戳");
        }
        long time = Long.parseLong(tick.timestamp());
        if (time < request.startTime() || time >= request.endTime() || time > System.currentTimeMillis()) {
            throw new ServiceException("Tick 时间须在所选小时内且不可晚于当前时间");
        }
        BigDecimal bid = decimal(tick.bid());
        if (bid.signum() <= 0 || decimal(tick.ask()).compareTo(bid) < 0 || decimal(tick.last()).signum() <= 0
            || tick.direction() == null || !tick.direction().matches("[012]")) {
            throw new ServiceException("Tick 价格、点差或方向错误");
        }
        decimal(tick.volume());
        decimal(tick.turnover());
        return String.join(",", tick.timestamp(), tick.bid(), tick.ask(),
            original == null ? "EXTERNAL_IMPORT" : original[3],
            original == null ? request.symbol() : original[4],
            original == null ? tick.timestamp() : original[5],
            original == null ? "NORMAL" : original[6],
            tick.last(), tick.volume(), tick.turnover(), tick.direction());
    }

    private static BigDecimal decimal(String value) {
        if (value == null || !DECIMAL.matcher(value).matches()) throw new ServiceException("请输入非负十进制数，最多 18 位小数");
        return new BigDecimal(value);
    }

    private static void validateScope(String symbol, Long time) {
        if (symbol == null || !SYMBOL.matcher(symbol).matches() || symbol.equals(".") || symbol.contains("..")
            || !symbol.equals(symbol.trim()) || time == null || time < 0 || time > System.currentTimeMillis()) {
            throw new ServiceException("交易品种或查询时间无效");
        }
    }

    private List<String> load(Path file, long hour) throws IOException {
        if (Files.notExists(file, LinkOption.NOFOLLOW_LINKS)) return new ArrayList<>();
        if (!Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS)) throw new IOException("INVALID_ARCHIVE_PATH");
        byte[] bytes;
        try (var input = Files.newInputStream(file, LinkOption.NOFOLLOW_LINKS)) {
            bytes = input.readNBytes(maxBytes + 1);
        }
        if (bytes.length > maxBytes) throw new ServiceException("Tick 归档超过大小限制");
        String content = StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(bytes)).toString();
        List<String> rows = JSON.readValue("[" + content + "]", new TypeReference<>() {});
        for (String row : rows) {
            String[] fields = row == null ? new String[0] : row.split(",", -1);
            if ((fields.length != 7 && fields.length != 11) || !fields[0].matches("[0-9]{1,13}")
                || Long.parseLong(fields[0]) / HOUR != hour / HOUR) {
                throw new ServiceException("Tick 归档格式或时间错误");
            }
        }
        return rows;
    }

    private static String revision(String symbol, long hour, List<String> rows) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            digest.update((symbol + ":" + hour).getBytes(StandardCharsets.UTF_8));
            for (String row : rows) {
                digest.update((byte) 0);
                digest.update(row.getBytes(StandardCharsets.UTF_8));
            }
            return HexFormat.of().formatHex(digest.digest());
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    private void replace(Path file, List<String> rows) throws IOException {
        byte[] json = JSON.writeValueAsBytes(rows);
        if (json.length - 2 > maxBytes) throw new ServiceException("写入后 Tick 归档将超过大小限制");
        Path temporary = Files.createTempFile(file.getParent(), ".ticks-", ".tmp");
        try {
            try (FileChannel channel = FileChannel.open(temporary, StandardOpenOption.WRITE)) {
                ByteBuffer data = ByteBuffer.wrap(json, 1, json.length - 2);
                while (data.hasRemaining()) channel.write(data);
                channel.force(true);
            }
            Files.move(temporary, file, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        } finally {
            Files.deleteIfExists(temporary);
        }
    }
}
