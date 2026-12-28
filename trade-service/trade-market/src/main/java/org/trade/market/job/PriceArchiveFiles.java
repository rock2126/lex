package org.trade.market.job;

import java.io.IOException;
import java.nio.channels.FileChannel;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.concurrent.locks.ReentrantLock;
import java.util.stream.Stream;

public final class PriceArchiveFiles {
    private static final ReentrantLock[] LOCKS = Stream.generate(ReentrantLock::new).limit(64).toArray(ReentrantLock[]::new);

    private PriceArchiveFiles() {}

    public static Path file(Path root, String symbol, long hour) throws IOException {
        if (!BatchSavePriceCron.isValidSymbol(symbol)) throw new IOException("INVALID_ARCHIVE_SYMBOL");
        Path directory = root.resolve(symbol).normalize();
        Path file = directory.resolve("price-" + symbol + "-" + hour + ".json");
        if (!root.equals(directory.getParent()) || Files.isSymbolicLink(directory) || Files.isSymbolicLink(file)) {
            throw new IOException("INVALID_ARCHIVE_PATH");
        }
        return file;
    }

    @FunctionalInterface
    public interface Write<T> {
        T apply(Path file) throws IOException;
    }

    public static <T> T write(Path root, String symbol, long hour, Write<T> operation) throws IOException {
        Path file = file(root, symbol, hour);
        Files.createDirectories(file.getParent());
        // 原子替换会更换归档 inode，追加与替换必须先锁定同一稳定文件。
        Path lockFile = file.resolveSibling(".archive.lock");
        ReentrantLock local = LOCKS[Math.floorMod(lockFile.hashCode(), LOCKS.length)];
        local.lock();
        try (FileChannel channel = FileChannel.open(lockFile, StandardOpenOption.CREATE,
                 StandardOpenOption.WRITE, LinkOption.NOFOLLOW_LINKS);
             var lock = channel.lock()) {
            return operation.apply(file);
        } finally {
            local.unlock();
        }
    }
}
