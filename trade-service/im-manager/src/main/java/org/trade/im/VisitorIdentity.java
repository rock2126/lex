package org.trade.im;

import static org.trade.im.ImTypes.*;

import com.google.common.net.InetAddresses;

import io.netty.handler.ipfilter.IpFilterRuleType;
import io.netty.handler.ipfilter.IpSubnetFilterRule;

import jakarta.servlet.http.HttpServletRequest;

import net.dreamlu.mica.ip2region.core.Ip2regionSearcher;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.net.InetSocketAddress;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

@Service
class VisitorIdentity {
    record Hints(String device, String zone, String screen, String language) {}

    record Origin(
            String ip,
            String region,
            String device,
            String browser,
            String os,
            String zone,
            String screen,
            String language,
            String identifier,
            String fingerprint,
            long visits,
            long seenAt) {}

    private final JdbcTemplate db;
    private final Optional<Ip2regionSearcher> geo;
    private final List<IpSubnetFilterRule> trusted;

    VisitorIdentity(
            JdbcTemplate db,
            Optional<Ip2regionSearcher> geo,
            @Value("${im.trusted-proxies:}") String proxies) {
        this.db = db;
        this.geo = geo;
        trusted =
                Arrays.stream(proxies.split(","))
                        .map(String::strip)
                        .filter(s -> !s.isEmpty())
                        .map(
                                s -> {
                                    String[] parts = s.split("/", -1);
                                    if (parts.length > 2)
                                        throw new IllegalArgumentException(
                                                "Invalid trusted proxy network");
                                    var ip = InetAddresses.forString(parts[0]);
                                    int mask =
                                            parts.length == 2
                                                    ? Integer.parseInt(parts[1])
                                                    : ip.getAddress().length * 8;
                                    if (mask <= 0)
                                        throw new IllegalArgumentException(
                                                "Invalid trusted proxy prefix");
                                    return new IpSubnetFilterRule(
                                            ip, mask, IpFilterRuleType.ACCEPT);
                                })
                        .toList();
    }

    private boolean trusted(String ip) {
        var peer = new InetSocketAddress(InetAddresses.forString(ip), 0);
        return trusted.stream().anyMatch(rule -> rule.matches(peer));
    }

    String ip(HttpServletRequest req) {
        String remote = req.getRemoteAddr();
        if (remote == null || !InetAddresses.isInetAddress(remote)) return "";
        String chain = req.getHeader("X-Forwarded-For");
        if (chain != null && chain.length() <= 2048) {
            String[] hops = chain.split(",", -1);
            for (int i = hops.length - 1; i >= 0 && trusted(remote); i--) {
                String hop = hops[i].strip();
                if (!InetAddresses.isInetAddress(hop)) break;
                remote = hop;
            }
        } else if (chain == null && trusted(remote)) {
            String real = req.getHeader("X-Real-IP");
            if (real != null && InetAddresses.isInetAddress(real.strip())) remote = real.strip();
        }
        return InetAddresses.toAddrString(InetAddresses.forString(remote));
    }

    private String region(String ip) {
        if (ip.isEmpty() || ip.contains(":") || geo.isEmpty()) return "";
        var address = InetAddresses.forString(ip);
        if (address.isSiteLocalAddress()
                || address.isLoopbackAddress()
                || address.isLinkLocalAddress()) return "";
        try {
            var info = geo.get().memorySearch(ip);
            if (info != null && info.getAddress() != null)
                return info.getAddress().substring(0, Math.min(160, info.getAddress().length()));
        } catch (RuntimeException ignored) {
            return "";
        }
        return "";
    }

    private static String safe(String field, String pattern) {
        return field != null && field.matches(pattern) ? field : "";
    }

    void recordVisit(
            Session session, Actor owner, Hints hints, HttpServletRequest req, String agentName) {
        String ip = ip(req);
        String ua =
                Optional.ofNullable(req.getHeader("User-Agent"))
                        .orElse("")
                        .toLowerCase(Locale.ROOT);
        String os =
                ua.contains("iphone") || ua.contains("ipad")
                        ? "iOS"
                        : ua.contains("android")
                                ? "Android"
                                : ua.contains("windows")
                                        ? "Windows"
                                        : ua.contains("macintosh")
                                                ? "macOS"
                                                : ua.contains("linux") ? "Linux" : "";
        String browser =
                ua.contains("dart/")
                        ? "App"
                        : ua.contains("edg/")
                                ? "Edge"
                                : ua.contains("firefox/") || ua.contains("fxios/")
                                        ? "Firefox"
                                        : ua.contains("chrome/") || ua.contains("crios/")
                                                ? "Chrome"
                                                : ua.contains("safari/") ? "Safari" : "";
        String device =
                ua.contains("ipad") || ua.contains("tablet")
                        ? "Tablet"
                        : ua.contains("mobile")
                                        || ua.contains("iphone")
                                        || ua.contains("android")
                                        || browser.equals("App")
                                ? "Mobile"
                                : os.isEmpty() ? "" : "Desktop";
        String token = hints == null ? "" : safe(hints.device(), "[0-9a-f]{32}");
        String zone = hints == null ? "" : safe(hints.zone(), "[A-Za-z0-9_+./-]{1,64}");
        String screen = hints == null ? "" : safe(hints.screen(), "[0-9]{2,5}x[0-9]{2,5}");
        String lang = hints == null ? "" : safe(hints.language(), "[A-Za-z-]{2,24}");
        String site = owner.tenant() + "|" + session.brand() + "|";
        String deviceKey = token.isEmpty() ? "" : ImIdentity.digest(site + token).substring(0, 16);
        String fingerprint =
                ImIdentity.digest(String.join("|", site, device, os, browser, zone, screen, lang))
                        .substring(0, 12);
        db.update(
                """
INSERT INTO im_session_origin(session_id,tenant,brand,ip,region,device,browser,os,zone,screen,language,
    device_key,fingerprint,agent_name,seen_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
ON DUPLICATE KEY UPDATE ip=VALUES(ip),region=VALUES(region),device=VALUES(device),
   browser=VALUES(browser),os=VALUES(os),zone=VALUES(zone),screen=VALUES(screen),language=VALUES(language),
   device_key=VALUES(device_key),fingerprint=VALUES(fingerprint),agent_name=VALUES(agent_name),seen_at=VALUES(seen_at)
""",
                session.id(),
                owner.tenant(),
                session.brand(),
                ip,
                region(ip),
                device,
                browser,
                os,
                zone,
                screen,
                lang,
                deviceKey,
                fingerprint,
                agentName == null ? "" : agentName.substring(0, Math.min(128, agentName.length())),
                now());
    }

    static String label(
            String actor,
            String name,
            String login,
            String email,
            String phone,
            String ip,
            String key) {
        if (actor.startsWith("g:")) {
            String suffix = key == null || key.isBlank() ? actor.substring(2) : key;
            return (ip == null || ip.isBlank() ? "" : ip + " · ")
                    + "#"
                    + suffix.substring(0, Math.min(8, suffix.length()));
        }
        for (String value : new String[] {name, login, email, phone}) {
            if (value == null || value.isBlank()) continue;
            String text = value.strip();
            int at = text.indexOf('@');
            if (at > 0) return text.charAt(0) + "***" + text.substring(at);
            if (text.matches("[+0-9 ()-]+")) {
                if (text.length() < 6 || text.equals(actor.substring(2))) continue;
                return "***" + text.substring(text.length() - 4);
            }
            return text;
        }
        return actor;
    }

    static Origin origin(JdbcTemplate db, Actor actor, Session session) {
        boolean identify = actor.supervisor() || actor.id().equals(session.agent());
        if (!identify) return null;
        return db
                .query(
                        """
SELECT o.*, (SELECT COUNT(*) FROM im_session_origin prior
WHERE o.device_key<>'' AND prior.device_key=o.device_key AND prior.brand=o.brand
  AND prior.tenant=o.tenant) AS visits
FROM im_session_origin o WHERE session_id=? AND tenant=? AND brand=?
""",
                        (row, i) ->
                                new Origin(
                                        row.getString("ip"),
                                        row.getString("region"),
                                        row.getString("device"),
                                        row.getString("browser"),
                                        row.getString("os"),
                                        row.getString("zone"),
                                        row.getString("screen"),
                                        row.getString("language"),
                                        row.getString("device_key"),
                                        row.getString("fingerprint"),
                                        row.getLong("visits"),
                                        row.getLong("seen_at")),
                        session.id(),
                        actor.tenant(),
                        session.brand())
                .stream()
                .findFirst()
                .orElse(null);
    }
}
