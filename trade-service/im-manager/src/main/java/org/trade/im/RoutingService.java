package org.trade.im;

import static org.trade.im.ImTypes.*;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

@Service
@Transactional(rollbackFor = Exception.class)
class RoutingService {
    static final long PRESENCE_TTL = 120_000;
    static final List<String> DEFAULT_TEAMS = List.of("deposit", "trading", "general", "review");
    private static final java.util.regex.Pattern INTERNAL_ROLE =
            java.util.regex.Pattern.compile(
                    "管理[员員者人]|主管|超管|后[台臺]|後[台臺]|系[统統]|坐席|admin|supervisor|superuser|root|quảntrị",
                    java.util.regex.Pattern.CASE_INSENSITIVE
                            | java.util.regex.Pattern.UNICODE_CASE);
    private final JdbcTemplate db;

    RoutingService(JdbcTemplate db) {
        this.db = db;
    }

    private static void supervisor(Actor actor) {
        require(actor.staff() && actor.supervisor(), 403, "SUPERVISOR_REQUIRED");
    }

    private static void validBrand(String brand) {
        require(brand != null && brand.matches("[A-Za-z0-9_-]{1,32}"), 400, "INVALID_BRAND");
    }

    static String team(String team) {
        require(
                team != null
                        && team.length() <= 32
                        && team.chars().noneMatch(Character::isISOControl),
                400,
                "INVALID_TEAM");
        return switch (team.strip()) {
            case "资金支持组", "資金支持組" -> "deposit";
            case "交易支持组", "交易支持組" -> "trading";
            case "综合客服组", "綜合客服組" -> "general";
            case "账户审核组", "帳戶審核組" -> "review";
            default -> team.strip();
        };
    }

    Policy policy(String tenant, String brand) {
        validBrand(brand);
        return db
                .query(
                        """
                        SELECT title,greeting,hours,auto_assign,csat,sla_minutes
                        FROM im_support_policy WHERE tenant=? AND brand=?
                        """,
                        (r, i) ->
                                new Policy(
                                        brand,
                                        r.getString(1),
                                        r.getString(2),
                                        r.getString(3),
                                        r.getBoolean(4),
                                        r.getBoolean(5),
                                        r.getInt(6)),
                        tenant,
                        brand)
                .stream()
                .findFirst()
                .orElse(new Policy(brand, "", "", "", false, true, 10));
    }

    public Policy settings(Actor actor, String brand) {
        supervisor(actor);
        return policy(actor.tenant(), brand);
    }

    public void save(Actor actor, Policy input) {
        supervisor(actor);
        validBrand(input.brand());
        require(
                input.title() != null
                        && input.title().length() <= 80
                        && input.greeting() != null
                        && input.greeting().length() <= 500
                        && input.hours() != null
                        && input.hours().length() <= 120
                        && input.slaMinutes() >= 1
                        && input.slaMinutes() <= 1440,
                400,
                "INVALID_POLICY");
        db.update(
                """
INSERT INTO im_support_policy(tenant,brand,title,greeting,hours,auto_assign,csat,sla_minutes)
VALUES(?,?,?,?,?,?,?,?)
ON DUPLICATE KEY UPDATE title=?,greeting=?,hours=?,auto_assign=?,csat=?,sla_minutes=?
""",
                actor.tenant(),
                input.brand(),
                input.title(),
                input.greeting(),
                input.hours(),
                input.autoAssign(),
                input.csat(),
                input.slaMinutes(),
                input.title(),
                input.greeting(),
                input.hours(),
                input.autoAssign(),
                input.csat(),
                input.slaMinutes());
        audit(actor, input.brand(), "POLICY", input.brand());
    }

    public String status(Actor actor) {
        return db
                .queryForList(
                        "SELECT status FROM im_presence WHERE tenant=? AND actor=? AND seen_at>?",
                        String.class,
                        actor.tenant(),
                        actor.id(),
                        now() - PRESENCE_TTL)
                .stream()
                .findFirst()
                .orElse("offline");
    }

    public void presence(Actor staff, String status) {
        require(staff.staff(), 403, "DESK_FORBIDDEN");
        require(
                status != null && Set.of("online", "busy", "away", "offline").contains(status),
                400,
                "INVALID_STATUS");
        long time = now();
        db.update(
                """
                INSERT INTO im_presence(tenant,actor,status,seen_at) VALUES(?,?,?,?)
                ON DUPLICATE KEY UPDATE status=?,seen_at=?
                """,
                staff.tenant(),
                staff.id(),
                status,
                time,
                status,
                time);
        audit(staff, staff.brand(), "PRESENCE", status);
    }

    void heartbeat(Actor staff) {
        long time = now();
        db.update(
                """
                UPDATE im_presence SET seen_at=? WHERE tenant=? AND actor=?
                AND seen_at>? AND seen_at<? AND status<>'offline'
                """,
                time,
                staff.tenant(),
                staff.id(),
                time - PRESENCE_TTL,
                time - 30000);
    }

    static final String AVAILABILITY =
            """
SELECT a.*,COALESCE(NULLIF(cfg.team,''),'general') AS team, COALESCE(cfg.capacity,5) AS capacity,
  COALESCE(nickname.public_name,'') AS public_name,
  COALESCE(loads.active,0) AS active,
  CASE WHEN p.seen_at>? THEN p.status ELSE 'offline' END AS presence,
  (p.actor IS NULL AND cfg.actor IS NULL) AS unconfigured
FROM (
""";
    static final String LOAD =
            """
) a
LEFT JOIN im_staff cfg ON cfg.tenant=? AND cfg.brand=? AND cfg.actor=a.actor
LEFT JOIN im_staff_alias nickname ON nickname.tenant=cfg.tenant AND nickname.brand=cfg.brand AND nickname.actor=a.actor
LEFT JOIN im_presence p ON p.tenant=? AND p.actor=a.actor
LEFT JOIN (
  SELECT s.agent,COUNT(*) AS active FROM im_session s
  LEFT JOIN im_session_metadata metadata ON metadata.session_id=s.id
  WHERE s.tenant=? AND s.brand=? AND s.kind='SUPPORT' AND s.state='HUMAN'
    AND COALESCE(metadata.snoozed_until,0)<=? GROUP BY s.agent
) loads ON loads.agent=a.actor
""";

    private static final String ELIGIBLE =
            """
            SELECT DISTINCT u.id,CONCAT('u:',u.id) AS actor,u.name
            """
                    + ImIdentity.DESK_ROLES
                    + """
                        AND (? OR EXISTS (SELECT 1 FROM im_queue_agent q WHERE q.tenant=?
                          AND q.brand=? AND q.actor=CONCAT('u:',u.id)))
                      """;

    private List<Staff> eligible(String tenant, String brand, String actor, String routeTeam) {
        validBrand(brand);
        String filter =
                routeTeam != null
                        ? " WHERE presence='online' AND active<capacity AND (?='' OR team=?) ORDER"
                                + " BY CASE WHEN team='general' THEN 0 ELSE 1 END,active,id LIMIT 1"
                        : " WHERE (?='' OR actor=?) ORDER BY id LIMIT 200";
        String value = routeTeam != null ? routeTeam : actor;
        return db.query(
                "SELECT * FROM (" + AVAILABILITY + ELIGIBLE + LOAD + ") staff" + filter,
                (r, i) ->
                        new Staff(
                                r.getString("actor"),
                                display(r.getString("name"), r.getString("actor")),
                                r.getString("presence"),
                                r.getInt("capacity"),
                                r.getLong("active"),
                                r.getString("team"),
                                r.getString("public_name")),
                now() - PRESENCE_TTL,
                tenant,
                "default".equals(brand),
                tenant,
                brand,
                tenant,
                brand,
                tenant,
                tenant,
                brand,
                now(),
                value,
                value);
    }

    boolean available(Actor customer) {
        return !db.queryForList(
                                """
SELECT 1 FROM im_presence WHERE tenant=? AND status='online' AND seen_at>? LIMIT 1
""",
                                Integer.class,
                                customer.tenant(),
                                now() - PRESENCE_TTL)
                        .isEmpty()
                && !eligible(customer.tenant(), customer.brand(), "", "").isEmpty();
    }

    public List<Staff> staff(Actor actor, String brand) {
        supervisor(actor);
        return eligible(actor.tenant(), brand, "", null);
    }

    public List<Mention> mentions(Actor actor, String brand) {
        require(
                actor.staff()
                        && (actor.supervisor()
                                || "default".equals(brand)
                                || !db.queryForList(
                                                "SELECT 1 FROM im_queue_agent WHERE tenant=? AND"
                                                        + " brand=? AND actor=?",
                                                Integer.class,
                                                actor.tenant(),
                                                brand,
                                                actor.id())
                                        .isEmpty()),
                403,
                "QUEUE_FORBIDDEN");
        return eligible(actor.tenant(), brand, "", null).stream()
                .map(staff -> new Mention(staff.id(), staff.name(), staff.team()))
                .toList();
    }

    List<Mention> mentionTargets(String tenant, Session session) {
        return db.query(
                """
                SELECT DISTINCT CONCAT('u:',u.id) AS actor,u.name,
                    COALESCE((SELECT NULLIF(team,'') FROM im_staff cfg WHERE cfg.tenant=?
                        AND cfg.brand=? AND cfg.actor=CONCAT('u:',u.id)),'general') AS team
                """
                        + ImIdentity.DESK_ROLES
                        + """
                          AND (r.role_alias='administrator' OR (
                              (? OR CONCAT('u:',u.id)=?) AND
                              (? OR EXISTS (SELECT 1 FROM im_queue_agent q WHERE q.tenant=?
                                          AND q.brand=? AND q.actor=CONCAT('u:',u.id)))))
                          ORDER BY actor LIMIT 200
                          """,
                (r, i) ->
                        new Mention(
                                r.getString("actor"),
                                display(r.getString("name"), r.getString("actor")),
                                r.getString("team")),
                tenant,
                session.brand(),
                tenant,
                "WAITING".equals(session.state()),
                session.agent(),
                "default".equals(session.brand()),
                tenant,
                session.brand());
    }

    public void assign(Actor actor, Assignment change) {
        supervisor(actor);
        require(change.capacity() >= 1 && change.capacity() <= 100, 400, "INVALID_CAPACITY");
        String team = team(change.team());
        String nickname = change.publicName() == null ? null : change.publicName().strip();
        if (nickname != null && !nickname.isEmpty()) {
            String compact =
                    java.text.Normalizer.normalize(nickname, java.text.Normalizer.Form.NFKC)
                            .replaceAll("[ .·’'_-]", "");
            require(
                    nickname.length() <= 32
                            && nickname.matches("[\\p{L}\\p{M} .·’'-]+")
                            && compact.codePoints().anyMatch(Character::isLetter)
                            && !INTERNAL_ROLE.matcher(compact).find(),
                    400,
                    "INVALID_PUBLIC_NAME");
        }
        require(
                change.id() != null && change.id().matches("u:[1-9][0-9]{0,18}"),
                400,
                "INVALID_AGENT");
        lockBrand(actor.tenant(), change.brand());
        var agent =
                eligible(actor.tenant(), change.brand(), change.id(), null).stream()
                        .findFirst()
                        .orElseThrow(() -> new Problem(400, "INVALID_AGENT"));
        require(change.capacity() >= agent.active(), 409, "CAPACITY_EXCEEDED");
        db.update(
                """
                INSERT INTO im_staff(tenant,brand,actor,capacity,team) VALUES(?,?,?,?,?)
                ON DUPLICATE KEY UPDATE capacity=?,team=?
                """,
                actor.tenant(),
                change.brand(),
                change.id(),
                change.capacity(),
                team,
                change.capacity(),
                team);
        if (nickname != null) {
            db.update(
                    """
                    INSERT INTO im_staff_alias(tenant,brand,actor,public_name) VALUES(?,?,?,?)
                    ON DUPLICATE KEY UPDATE public_name=?
                    """,
                    actor.tenant(),
                    change.brand(),
                    change.id(),
                    nickname,
                    nickname);
        }
        audit(actor, change.brand(), "STAFF", change.id());
    }

    List<String> teams(String tenant, String brand) {
        var names = new LinkedHashSet<>(DEFAULT_TEAMS);
        names.addAll(
                db.queryForList(
                        """
                        SELECT DISTINCT cfg.team FROM im_staff cfg
                        JOIN (
                        """
                                + ELIGIBLE
                                + """
                                  ) agents ON agents.actor=cfg.actor
                                  WHERE cfg.tenant=? AND cfg.brand=? AND cfg.team<>''
                                  ORDER BY cfg.team LIMIT 200
                                  """,
                        String.class,
                        tenant,
                        "default".equals(brand),
                        tenant,
                        brand,
                        tenant,
                        brand));
        return List.copyOf(names);
    }

    String requireTeam(String tenant, String brand, String target) {
        String name = team(target);
        require(
                DEFAULT_TEAMS.contains(name) || teams(tenant, brand).contains(name),
                400,
                "INVALID_TEAM");
        return name;
    }

    void setTeam(Session session, String team) {
        db.update(
                """
                INSERT INTO im_session_metadata(session_id,team) VALUES(?,?)
                ON DUPLICATE KEY UPDATE team=?
                """,
                session.id(),
                team,
                team);
    }

    void markDeposit(Session session) {
        String labels =
                db
                        .queryForList(
                                "SELECT labels FROM im_session_metadata WHERE session_id=?",
                                String.class,
                                session.id())
                        .stream()
                        .findFirst()
                        .orElse("");
        var values = labels.isEmpty() ? List.<String>of() : List.of(labels.split("\n"));
        if (values.size() < 12 && !values.contains("入金未到账"))
            labels = labels.isEmpty() ? "入金未到账" : labels + "\n入金未到账";
        db.update(
                """
                INSERT INTO im_session_metadata(session_id,team,labels) VALUES(?,'deposit',?)
                ON DUPLICATE KEY UPDATE team=COALESCE(NULLIF(team,''),'deposit'),labels=?
                """,
                session.id(),
                labels,
                labels);
    }

    // All assignment paths lock the brand before counting slots under READ COMMITTED.
    void lockBrand(String tenant, String brand) {
        db.queryForList(
                "SELECT brand FROM im_brand WHERE tenant=? AND brand=? FOR UPDATE",
                String.class,
                tenant,
                brand);
    }

    private record Availability(String presence, boolean unconfigured, boolean full) {}

    void requireAvailable(Actor actor, Session session, boolean goOnline) {
        lockBrand(actor.tenant(), session.brand());
        if (goOnline) {
            // Lock this seat even on first use, so another tab's busy/away choice is preserved.
            db.update(
                    """
                    INSERT INTO im_presence(tenant,actor,status,seen_at) VALUES(?,?,'offline',0)
                    ON DUPLICATE KEY UPDATE actor=?
                    """,
                    actor.tenant(),
                    actor.id(),
                    actor.id());
        }
        Availability seat =
                db.queryForObject(
                        AVAILABILITY + "SELECT CONCAT('',?) AS actor" + LOAD,
                        (r, i) ->
                                new Availability(
                                        r.getString("presence"),
                                        r.getBoolean("unconfigured"),
                                        r.getLong("active") >= r.getInt("capacity")),
                        now() - PRESENCE_TTL,
                        actor.id(),
                        actor.tenant(),
                        session.brand(),
                        actor.tenant(),
                        actor.tenant(),
                        session.brand(),
                        now());
        require(!seat.full(), 409, "AGENT_AT_CAPACITY");
        switch (seat.presence()) {
            case "online" -> {}
            case "busy" -> throw new Problem(409, "AGENT_BUSY");
            case "away" -> throw new Problem(409, "AGENT_AWAY");
            case "offline" -> {
                require(goOnline || seat.unconfigured(), 409, "AGENT_OFFLINE");
                if (goOnline) presence(actor, "online");
            }
            default -> throw new Problem(409, "AGENT_UNAVAILABLE");
        }
    }

    String recipient(Actor customer, Session session, String target) {
        require(
                target == null || target.isBlank() || target.equals("deposit"),
                400,
                "INVALID_TEAM");
        if ("deposit".equals(target)) setTeam(session, "deposit");
        lockBrand(customer.tenant(), session.brand());
        var enabled =
                db.queryForList(
                        """
SELECT auto_assign FROM im_support_policy WHERE tenant=? AND brand=? FOR UPDATE
""",
                        Boolean.class,
                        customer.tenant(),
                        session.brand());
        if (enabled.isEmpty() || !enabled.get(0)) return null;
        String team =
                db
                        .queryForList(
                                "SELECT team FROM im_session_metadata WHERE session_id=?",
                                String.class,
                                session.id())
                        .stream()
                        .findFirst()
                        .orElse("");
        return eligible(customer.tenant(), session.brand(), "", team).stream()
                .findFirst()
                .map(Staff::id)
                .orElse(null);
    }

    void audit(Actor actor, String brand, String action, String target) {
        db.update(
                """
                INSERT INTO im_audit(id,tenant,brand,actor,action,target,created_at)
                VALUES(?,?,?,?,?,?,?)
                """,
                id(),
                actor.tenant(),
                brand,
                actor.id(),
                action,
                target,
                now());
    }

    void transition(Session session, String actor, String action) {
        db.update(
                """
                INSERT INTO im_audit(id,tenant,brand,actor,action,target,created_at)
                SELECT ?,tenant,brand,?,?,id,? FROM im_session WHERE id=?
                """,
                id(),
                actor,
                action,
                now(),
                session.id());
    }

    public List<Audit> audit(Actor actor) {
        supervisor(actor);
        return db.query(
                """
                SELECT id,actor,action,brand,target,created_at FROM im_audit WHERE tenant=?
                ORDER BY created_at DESC,id DESC LIMIT 100
                """,
                (r, i) ->
                        new Audit(
                                r.getString(1),
                                r.getString(2),
                                r.getString(3),
                                r.getString(4),
                                r.getString(5),
                                r.getLong(6)),
                actor.tenant());
    }
}
