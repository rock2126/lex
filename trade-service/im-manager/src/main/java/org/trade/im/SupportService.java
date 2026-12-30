package org.trade.im;

import static org.trade.im.ImTypes.*;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

@Service
@Transactional(rollbackFor = Exception.class)
class SupportService {
    private static final Pattern MENTION = Pattern.compile("@(u:[1-9][0-9]{0,18})(?![0-9])");
    private static final Set<String> PRIORITIES = Set.of("low", "normal", "high", "urgent");
    private static final String SCOPE =
            """
            s.tenant=:tenant AND s.kind='SUPPORT' AND (:supervisor OR (
                (s.agent=:staff OR s.state='WAITING') AND
                (CAST(s.brand AS BINARY(32))=CAST('default' AS BINARY(32)) OR EXISTS (
                    SELECT 1 FROM im_queue_agent q WHERE q.tenant=s.tenant
                    AND q.brand=s.brand AND q.actor=:staff))))
            """;
    private static final String INBOX =
            """
FROM (
  SELECT s.*,COALESCE(md.priority,'normal') AS priority,COALESCE(md.labels,'') AS labels,
    COALESCE(NULLIF(md.team,''),NULLIF(cfg.team,''),'general') AS team,COALESCE(pol.sla_minutes,10) AS sla_minutes,
    CASE WHEN md.snoozed_until>:now THEN md.snoozed_until ELSE 0 END AS snoozed_until,
    CASE WHEN s.state IN ('WAITING','HUMAN') AND s.seq>0 THEN (
      SELECT m.created_at FROM im_message m WHERE m.session_id=s.id
        AND (m.kind IN ('USER','DEPOSIT') OR (m.kind='SYSTEM' AND m.body IN ('USER_REQUEST','REOPENED')))
        AND m.seq>COALESCE((SELECT MAX(a.seq) FROM im_message a
          WHERE a.session_id=s.id AND (a.kind IN ('AGENT','AI')
            OR (a.kind='SYSTEM' AND a.body IN ('AI_RESUMED','CLOSED','LINKED')))),0)
      ORDER BY m.seq LIMIT 1
    ) END AS waiting_since
  FROM im_session s LEFT JOIN im_session_metadata md ON md.session_id=s.id
  LEFT JOIN im_support_policy pol ON pol.tenant=s.tenant AND pol.brand=s.brand
  LEFT JOIN im_staff cfg ON cfg.tenant=s.tenant AND cfg.brand=s.brand AND cfg.actor=s.agent
  WHERE
"""
                    + SCOPE
                    + ") x ";
    private static final String ACTIVE = "x.state<>'CLOSED' AND x.snoozed_until=0";
    private static final String WAITING =
            """
            x.state='WAITING' AND x.snoozed_until=0 AND x.reason NOT IN
              ('NO_KNOWLEDGE','AI_UNAVAILABLE','AI_DISABLED','AI_BUSY','ATTACHMENT_REVIEW')
            """;
    private static final String MINE = "x.state='HUMAN' AND x.agent=:staff AND x.snoozed_until=0";
    private static final String UNANSWERED = "x.waiting_since IS NOT NULL AND x.snoozed_until=0";
    private static final String SNOOZED = "x.snoozed_until>0";
    private static final String MENTIONS =
            ACTIVE
                    + " AND EXISTS (SELECT 1 FROM im_mention mn WHERE mn.session_id=x.id AND"
                    + " mn.actor=:staff)";
    private static final String OVERDUE =
            UNANSWERED + " AND x.waiting_since+60000*x.sla_minutes<:now";
    private static final String HISTORY = "x.state='CLOSED'";
    private static final String AGENT_NAME =
            """
            LEFT JOIN blade_user ag ON ag.tenant_id=:tenant AND ag.is_deleted=0
              AND ag.id=CAST(SUBSTRING(x.agent,3) AS DECIMAL(20,0))
            """;
    private static final String CUSTOMER_COLUMNS =
            """
cu.name AS customer_name,cu.account AS login_name,cu.email AS contact_email,cu.phone AS contact_phone,
origin.ip AS origin_ip,origin.device_key,origin.agent_name AS partner_name
""";
    private static final String CUSTOMER_JOIN =
            """
LEFT JOIN blade_user cu ON cu.tenant_id=:tenant AND cu.is_deleted=0
    AND cu.id=CASE WHEN x.customer LIKE 'u:%' THEN CAST(SUBSTRING(x.customer,3) AS DECIMAL(20,0)) END
LEFT JOIN im_session_origin origin ON origin.session_id=x.id AND origin.tenant=:tenant
""";

    private static String customerName(java.sql.ResultSet r) throws java.sql.SQLException {
        String actor = r.getString("customer");
        String name =
                actor.startsWith("a:") ? r.getString("partner_name") : r.getString("customer_name");
        return VisitorIdentity.label(
                actor,
                name,
                r.getString("login_name"),
                r.getString("contact_email"),
                r.getString("contact_phone"),
                r.getString("origin_ip"),
                r.getString("device_key"));
    }

    private static final String PREVIEW =
            """
,ag.name AS agent_name,
COALESCE((SELECT LEFT(COALESCE(NULLIF(m.body,''),f.filename),200)
  FROM im_message m LEFT JOIN im_attachment f ON f.session_id=m.session_id AND f.seq=m.seq
  WHERE m.session_id=x.id AND m.kind<>'SYSTEM' ORDER BY m.seq DESC LIMIT 1),'') AS preview
""";
    private static final String ITEMS =
            "SELECT x.*,"
                    + CUSTOMER_COLUMNS
                    + PREVIEW
                    + """
  ,(SELECT COUNT(*) FROM im_message m WHERE m.session_id=x.id AND m.kind IN ('USER','DEPOSIT')
    AND m.seq>COALESCE(r.read_seq,0)) AS unread
"""
                    + INBOX
                    + AGENT_NAME
                    + CUSTOMER_JOIN
                    + """
LEFT JOIN im_reader r ON r.session_id=x.id AND r.actor=:staff
WHERE
""";

    private final JdbcTemplate db;
    private final NamedParameterJdbcTemplate sql;
    private final ConversationService chats;
    private final RoutingService routing;

    SupportService(JdbcTemplate db, ConversationService chats, RoutingService routing) {
        this.routing = routing;
        this.db = db;
        this.sql = new NamedParameterJdbcTemplate(db);
        this.chats = chats;
    }

    private MapSqlParameterSource scope(Actor staff) {
        require(staff.staff(), 403, "DESK_FORBIDDEN");
        return new MapSqlParameterSource()
                .addValue("staff", staff.id())
                .addValue("supervisor", staff.supervisor())
                .addValue("tenant", staff.tenant())
                .addValue("now", now());
    }

    @Transactional(readOnly = true)
    public Session assistSession(Actor actor, String id) {
        var session = chats.load(actor.tenant(), id, false);
        chats.checkRead(actor, session);
        require(
                chats.canManage(actor, session) && "HUMAN".equals(session.state()),
                403,
                "CLAIM_REQUIRED");
        require(chats.aiEnabled(actor.tenant(), session.brand()), 409, "AI_DISABLED");
        return session;
    }

    @Transactional(readOnly = true)
    public Participant participant(Actor owner) {
        require(!owner.staff(), 403, "SESSION_FORBIDDEN");
        boolean online = routing.available(owner);
        return db
                .query(
                        ConversationService.CUSTOMER_LIST
                                + """
 AND s.customer=? AND s.kind='SUPPORT' ORDER BY s.updated_at DESC,s.id DESC LIMIT 1
""",
                        (r, i) ->
                                new Participant(
                                        owner.id(),
                                        online,
                                        ConversationService.SESSION.mapRow(r, i),
                                        r.getString("preview"),
                                        r.getLong("unread")),
                        owner.id(),
                        owner.id(),
                        owner.tenant(),
                        owner.brand(),
                        owner.id())
                .stream()
                .findFirst()
                .orElse(new Participant(owner.id(), online, null, "", 0));
    }

    public List<InboxItem> inbox(
            Actor staff,
            String tab,
            String keyword,
            String priority,
            long before,
            String cursor,
            String team) {
        String filter =
                switch (tab) {
                    case "all" -> ACTIVE;
                    case "waiting" -> WAITING;
                    case "mine" -> MINE;
                    case "unanswered" -> UNANSWERED;
                    case "snoozed" -> SNOOZED;
                    case "history" -> HISTORY;
                    case "overdue" -> OVERDUE;
                    case "rated" -> "EXISTS (SELECT 1 FROM im_rating rt WHERE rt.session_id=x.id)";
                    case "mentions" -> MENTIONS;
                    default -> throw new Problem(400, "INVALID_TAB");
                };
        require(
                keyword.length() <= 128 && (priority.isEmpty() || PRIORITIES.contains(priority)),
                400,
                "INVALID_INPUT");
        chats.heartbeat(staff);
        var params =
                scope(staff)
                        .addValue("before", before <= 0 ? Long.MAX_VALUE : before)
                        .addValue("cursor", cursor == null || cursor.isBlank() ? "~" : cursor)
                        .addValue("priority", priority)
                        .addValue("keyword", keyword.strip());
        if (!team.isBlank()) {
            params.addValue("team", RoutingService.team(team));
            filter += " AND x.team=:team";
        }
        if (!priority.isEmpty()) filter += " AND x.priority=:priority";
        if (!keyword.isBlank()) {
            filter +=
                    " AND "
                            + """
(LOCATE(:keyword,x.id)>0 OR LOCATE(:keyword,x.customer)>0
  OR LOCATE(:keyword,x.agent)>0 OR LOCATE(:keyword,x.labels)>0
  OR LOCATE(:keyword,cu.name)>0 OR LOCATE(:keyword,origin.agent_name)>0
  OR LOCATE(:keyword,origin.device_key)>0 OR LOCATE(:keyword,origin.ip)>0
  OR (LENGTH(:keyword)>=6 AND (cu.account=:keyword OR cu.email=:keyword OR cu.phone=:keyword))
  OR LOCATE(:keyword,ag.name)>0
  OR EXISTS (SELECT 1 FROM im_message m WHERE m.session_id=x.id
    AND m.kind<>'SYSTEM' AND LOCATE(:keyword,m.body)>0)
""";
            if (staff.roles() != null
                    && !staff.roles().isBlank()
                    && keyword.strip().matches("[A-Za-z0-9_./-]{5,128}")) {
                params.addValue("selectedRoles", staff.roles())
                        .addValue("operator", Long.parseLong(staff.id().substring(2)));
                filter += SupportContext.ORDER_MATCH;
            }
            filter += ")";
        }
        return items(
                filter
                        + """
                           AND (x.updated_at<:before OR (x.updated_at=:before AND x.id<:cursor))
                          ORDER BY x.updated_at DESC,x.id DESC LIMIT 50
                          """,
                params);
    }

    private List<InboxItem> items(String filter, MapSqlParameterSource params) {
        return sql.query(
                ITEMS + filter,
                params,
                (r, i) -> {
                    var session = ConversationService.SESSION.mapRow(r, i);
                    String labels = r.getString("labels");
                    return new InboxItem(
                            session,
                            r.getString("preview"),
                            r.getLong("unread"),
                            r.getLong("waiting_since"),
                            r.getString("priority"),
                            labels.isEmpty() ? List.of() : List.of(labels.split("\n")),
                            r.getLong("snoozed_until"),
                            customerName(r),
                            display(r.getString("agent_name"), session.agent()),
                            r.getString("team"),
                            r.getInt("sla_minutes"));
                });
    }

    @Transactional(readOnly = true)
    public Overview overview(Actor staff) {
        var params = scope(staff);
        var teams = new LinkedHashMap<String, Team>();
        RoutingService.DEFAULT_TEAMS.forEach(name -> teams.put(name, new Team(name, 0)));
        sql.query(
                "SELECT x.team,COUNT(*) "
                        + INBOX
                        + "WHERE "
                        + ACTIVE
                        + " GROUP BY x.team ORDER BY x.team",
                params,
                r -> {
                    String name = r.getString(1);
                    teams.put(name, new Team(name, r.getLong(2)));
                });
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        params.addValue("today", today.toEpochDay() * 86400000L)
                .addValue("present", now() - RoutingService.PRESENCE_TTL);
        var events = trend(params, today);
        List<AgentLoad> agents =
                staff.supervisor()
                        ? sql.query(
                                """
SELECT x.agent,ag.name,x.brand,COALESCE(NULLIF(cf.team,''),'general') AS team,
   COALESCE(cf.capacity,5) AS capacity,COALESCE(p.status,'offline') AS presence,
   COUNT(CASE WHEN x.state='HUMAN' AND x.snoozed_until=0 THEN 1 END) AS active,
   COUNT(CASE WHEN %s THEN 1 END) AS unanswered,
   COUNT(CASE WHEN x.state='CLOSED' THEN 1 END) AS solved
"""
                                                .formatted(UNANSWERED)
                                        + INBOX
                                        + AGENT_NAME
                                        + """
LEFT JOIN im_staff cf ON cf.tenant=x.tenant AND cf.brand=x.brand AND cf.actor=x.agent
LEFT JOIN im_presence p ON p.tenant=x.tenant AND p.actor=x.agent AND p.seen_at>:present
WHERE x.agent IS NOT NULL AND (x.state='HUMAN' OR (x.state='CLOSED' AND x.updated_at>=:today))
GROUP BY x.agent,ag.name,x.brand,cf.team,cf.capacity,p.status
ORDER BY active DESC,x.agent,x.brand LIMIT 100
""",
                                params,
                                (r, i) ->
                                        new AgentLoad(
                                                r.getString("agent"),
                                                display(r.getString("name"), r.getString("agent")),
                                                r.getLong("active"),
                                                r.getLong("unanswered"),
                                                r.getLong("solved"),
                                                r.getString("brand"),
                                                r.getString("team"),
                                                r.getString("presence"),
                                                r.getInt("capacity")))
                        : List.of();
        return sql.queryForObject(
                """
SELECT COUNT(CASE WHEN %s THEN 1 END),COUNT(CASE WHEN %s THEN 1 END),
       COUNT(CASE WHEN %s THEN 1 END),COUNT(CASE WHEN %s THEN 1 END),
       COUNT(CASE WHEN %s THEN 1 END),COUNT(CASE WHEN %s THEN 1 END),
       COUNT(CASE WHEN %s THEN 1 END),
       COUNT(rt.score),COUNT(CASE WHEN rt.score>=4 THEN 1 END),COUNT(CASE WHEN %s THEN 1 END)
"""
                                .formatted(
                                        ACTIVE,
                                        WAITING,
                                        MINE,
                                        UNANSWERED,
                                        SNOOZED,
                                        HISTORY,
                                        OVERDUE,
                                        MENTIONS)
                        + INBOX
                        + "LEFT JOIN im_rating rt ON rt.session_id=x.id",
                params,
                (r, i) ->
                        new Overview(
                                r.getLong(1),
                                r.getLong(2),
                                r.getLong(3),
                                r.getLong(4),
                                r.getLong(5),
                                r.getLong(6),
                                r.getLong(7),
                                r.getLong(8),
                                r.getLong(9),
                                agents,
                                r.getLong(10),
                                List.copyOf(teams.values()),
                                events.daily(),
                                events.hourly(),
                                staff.supervisor()));
    }

    private record Activity(List<Trend> daily, List<Trend> hourly) {}

    private Activity trend(MapSqlParameterSource params, LocalDate today) {
        LocalDate first = today.minusDays(6);
        params.addValue("start", first.toEpochDay() * 86400000L);
        var days = new HashMap<LocalDate, Trend>();
        var hours = new java.util.ArrayList<Trend>();
        for (int i = 0; i < 24; i++)
            hours.add(new Trend(String.format(java.util.Locale.ROOT, "%02d", i), 0, 0));
        sql.query(
                """
SELECT FLOOR((event_time-MOD(event_time,3600000))/3600000),SUM(received),SUM(closed) FROM (
  SELECT m.created_at AS event_time,1 AS received,0 AS closed
  FROM im_session s JOIN im_message m ON m.session_id=s.id AND m.seq=1
  WHERE m.created_at>=:start AND
"""
                        + SCOPE
                        + """
                            UNION ALL
                            SELECT s.updated_at,0,1 FROM im_session s
                            WHERE s.state='CLOSED' AND s.updated_at>=:start AND
                          """
                        + SCOPE
                        + ") events GROUP BY FLOOR((event_time-MOD(event_time,3600000))/3600000)",
                params,
                r -> {
                    long hour = r.getLong(1);
                    LocalDate day = LocalDate.ofEpochDay(hour / 24);
                    long received = r.getLong(2), closed = r.getLong(3);
                    days.merge(
                            day,
                            new Trend(day.toString(), received, closed),
                            (a, b) ->
                                    new Trend(
                                            a.day(),
                                            a.received() + b.received(),
                                            a.closed() + b.closed()));
                    if (day.equals(today)) {
                        int index = (int) (hour % 24);
                        hours.set(index, new Trend(hours.get(index).day(), received, closed));
                    }
                });
        return new Activity(
                first.datesUntil(first.plusDays(7))
                        .map(day -> days.getOrDefault(day, new Trend(day.toString(), 0, 0)))
                        .toList(),
                hours);
    }

    @Transactional(readOnly = true)
    public List<Contact> contacts(Actor staff, String keyword, long before, String cursor) {
        require(keyword.length() <= 128, 400, "INVALID_INPUT");
        var params =
                scope(staff)
                        .addValue("keyword", keyword.strip())
                        .addValue("before", before <= 0 ? Long.MAX_VALUE : before)
                        .addValue("cursor", cursor == null || cursor.isBlank() ? "~" : cursor);
        return sql.query(
                """
                SELECT x.*,
"""
                        + CUSTOMER_COLUMNS
                        + PREVIEW
                        + """
,COALESCE(origin.region,'') AS region
FROM (
                   SELECT s.*,ROW_NUMBER() OVER (PARTITION BY s.customer,s.brand
                     ORDER BY s.updated_at DESC,s.id DESC) AS position_id,
                     COUNT(*) OVER (PARTITION BY s.customer,s.brand) AS total
                   FROM im_session s WHERE
"""
                        + SCOPE
                        + """
) x
"""
                        + CUSTOMER_JOIN
                        + AGENT_NAME
                        + """
WHERE x.position_id=1 AND (LOCATE(:keyword,x.customer)>0 OR LOCATE(:keyword,cu.name)>0 OR LOCATE(:keyword,origin.agent_name)>0
                OR LOCATE(:keyword,origin.device_key)>0 OR LOCATE(:keyword,origin.ip)>0
                OR (LENGTH(:keyword)>=6 AND (cu.account=:keyword OR cu.email=:keyword OR cu.phone=:keyword)))
  AND (x.updated_at<:before OR (x.updated_at=:before AND x.id<:cursor))
ORDER BY x.updated_at DESC,x.id DESC LIMIT 50
""",
                params,
                (r, i) ->
                        new Contact(
                                r.getString("customer"),
                                customerName(r),
                                r.getString("brand"),
                                r.getLong("total"),
                                ConversationService.SESSION.mapRow(r, i),
                                r.getString("region"),
                                display(r.getString("agent_name"), r.getString("agent")),
                                r.getString("preview")));
    }

    @Transactional(readOnly = true)
    public Monitor monitor(Actor staff) {
        var params = scope(staff);
        var ratings =
                sql.query(
                        """
SELECT x.id,x.customer,rt.score,rt.solved,rt.feedback,
"""
                                + CUSTOMER_COLUMNS
                                + """
FROM im_rating rt JOIN im_session x ON rt.session_id=x.id
"""
                                + CUSTOMER_JOIN
                                + """
WHERE
"""
                                + SCOPE.replace("s.", "x.")
                                + " ORDER BY rt.created_at DESC,x.id DESC LIMIT 10",
                        params,
                        (r, i) ->
                                new Feedback(
                                        r.getString(1),
                                        customerName(r),
                                        r.getInt("score"),
                                        r.getString("solved"),
                                        r.getString("feedback")));
        var alerts =
                items(OVERDUE + " ORDER BY x.waiting_since,x.id LIMIT 5", params).stream()
                        .map(
                                x ->
                                        new Alert(
                                                x.session().id(),
                                                x.customerName(),
                                                x.waitingSince(),
                                                x.priority()))
                        .toList();
        return new Monitor(ratings, alerts);
    }

    @Transactional(readOnly = true)
    public Detail detail(Actor staff, String id) {
        var params = scope(staff).addValue("id", id);
        var item =
                items("x.id=:id", params).stream()
                        .findFirst()
                        .orElseThrow(() -> new Problem(404, "SESSION_NOT_FOUND"));
        var notes =
                db.query(
                        """
                        SELECT id,author,body,created_at FROM im_note WHERE session_id=?
                        ORDER BY created_at DESC,id DESC LIMIT 100
                        """,
                        (r, i) ->
                                new Note(
                                        r.getString(1),
                                        r.getString(2),
                                        r.getString(3),
                                        r.getLong(4)),
                        id);
        var history =
                sql.query(
                        "SELECT s.* FROM im_session s WHERE "
                                + SCOPE
                                + """
AND s.customer=:customer AND s.brand=:brand AND s.id<>:id AND s.state='CLOSED'
ORDER BY s.updated_at DESC,s.id DESC LIMIT 50
""",
                        params.addValue("customer", item.session().customer())
                                .addValue("brand", item.session().brand()),
                        ConversationService.SESSION);
        var resolution =
                db
                        .queryForList(
                                "SELECT resolution FROM im_session_metadata WHERE session_id=?",
                                String.class,
                                id)
                        .stream()
                        .findFirst()
                        .orElse("");
        return new Detail(
                item,
                notes,
                findRating(id),
                history,
                resolution,
                routing.teams(staff.tenant(), item.session().brand()),
                db.query(
                        """
SELECT closed_version,agent,resolution,closed_at,score,solved,feedback FROM im_resolution_archive
WHERE session_id=? ORDER BY closed_version DESC LIMIT 30
""",
                        (r, i) ->
                                new PreviousResolution(
                                        r.getInt(1),
                                        r.getString(2),
                                        r.getString(3),
                                        r.getLong(4),
                                        r.getObject(5) == null
                                                ? null
                                                : new Rating(
                                                        r.getInt(5),
                                                        r.getString(6),
                                                        r.getString(7))),
                        id));
    }

    @Transactional(readOnly = true)
    public List<Mention> mentions(Actor actor, String brand, String sessionId) {
        require(actor.staff(), 403, "DESK_FORBIDDEN");
        Session s = chats.load(actor.tenant(), sessionId, false);
        chats.checkRead(actor, s);
        require(s.brand().equals(brand), 403, "QUEUE_FORBIDDEN");
        return routing.mentionTargets(actor.tenant(), s);
    }

    private Session manage(Actor staff, String id) {
        Session s = chats.load(staff.tenant(), id, true);
        chats.checkRead(staff, s);
        require(chats.canManage(staff, s), 403, "CLAIM_REQUIRED");
        return s;
    }

    public void note(Actor staff, String id, String clientId, String body) {
        String content = text(body, 4000);
        require(
                clientId != null && clientId.matches("[a-zA-Z0-9_-]{1,64}"),
                400,
                "INVALID_MESSAGE_ID");
        Session s = manage(staff, id);
        var saved =
                db.queryForList(
                        "SELECT body FROM im_note WHERE session_id=? AND author=? AND client_id=?",
                        String.class,
                        s.id(),
                        staff.id(),
                        clientId);
        if (!saved.isEmpty()) {
            require(content.equals(saved.get(0)), 409, "ID_ALREADY_USED");
            return;
        }
        db.update(
                """
INSERT INTO im_note(id,session_id,author,client_id,body,created_at) VALUES(?,?,?,?,?,?)
""",
                id(),
                s.id(),
                staff.id(),
                clientId,
                content,
                now());
        var requested =
                MENTION.matcher(content)
                        .results()
                        .map(match -> match.group(1))
                        .distinct()
                        .limit(20)
                        .toList();
        if (!requested.isEmpty())
            routing.mentionTargets(staff.tenant(), s).stream()
                    .map(Mention::id)
                    .filter(requested::contains)
                    .forEach(
                            actor ->
                                    db.update(
                                            """
                                            INSERT INTO im_mention(session_id,actor) VALUES(?,?)
                                            ON DUPLICATE KEY UPDATE actor=im_mention.actor
                                            """,
                                            s.id(),
                                            actor));
        routing.audit(staff, s.brand(), "NOTE", s.id());
    }

    public void metadata(Actor staff, String id, Metadata patch) {
        Session s = manage(staff, id);
        require(!s.state().equals("CLOSED"), 409, "SESSION_CLOSED");
        String priority = patch.priority();
        String labels = null;
        Long until = patch.snoozedUntil();
        String team =
                patch.team() == null
                        ? null
                        : patch.team().isBlank()
                                ? ""
                                : routing.requireTeam(staff.tenant(), s.brand(), patch.team());
        require(
                priority != null || patch.labels() != null || until != null || team != null,
                400,
                "INVALID_INPUT");
        require(priority == null || PRIORITIES.contains(priority), 400, "INVALID_PRIORITY");
        if (patch.labels() != null) {
            require(patch.labels().size() <= 12, 400, "INVALID_LABELS");
            labels =
                    String.join(
                            "\n",
                            patch.labels().stream()
                                    .map(
                                            value -> {
                                                String label = text(value, 32);
                                                require(
                                                        label.chars()
                                                                .noneMatch(Character::isISOControl),
                                                        400,
                                                        "INVALID_LABELS");
                                                return label;
                                            })
                                    .distinct()
                                    .toList());
        }
        require(
                until == null
                        || until == 0
                        || (until > 0
                                && until <= now() + 365L * 86400000
                                && (s.state().equals("HUMAN") || s.state().equals("WAITING"))),
                400,
                "INVALID_SNOOZE");
        db.update(
                """
                INSERT INTO im_session_metadata(session_id,priority,labels,snoozed_until,team)
                VALUES(?,?,?,?,?)
                ON DUPLICATE KEY UPDATE priority=COALESCE(?,priority),labels=COALESCE(?,labels),
                    snoozed_until=COALESCE(?,snoozed_until),team=COALESCE(?,team)
                """,
                s.id(),
                priority == null ? "normal" : priority,
                labels == null ? "" : labels,
                until == null ? 0L : until,
                team == null ? "" : team,
                priority,
                labels,
                until,
                team);
        routing.audit(staff, s.brand(), "METADATA", s.id());
    }

    private Rating findRating(String id) {
        return db
                .query(
                        """
                        SELECT score,solved,feedback FROM im_rating WHERE session_id=?
                        """,
                        (r, i) -> new Rating(r.getInt(1), r.getString(2), r.getString(3)),
                        id)
                .stream()
                .findFirst()
                .orElse(null);
    }

    private Session rateable(Actor owner, String id, boolean lock) {
        Session s = chats.load(owner.tenant(), id, lock);
        require(
                !owner.staff()
                        && s.kind().equals("SUPPORT")
                        && s.customer().equals(owner.id())
                        && s.brand().equals(owner.brand()),
                403,
                "SESSION_FORBIDDEN");
        require(s.state().equals("CLOSED"), 409, "SESSION_OPEN");
        return s;
    }

    @Transactional(readOnly = true)
    public Rating rating(Actor owner, String id) {
        Rating rating = findRating(rateable(owner, id, false).id());
        return rating == null ? new Rating(0, "", "") : rating;
    }

    public void rate(Actor owner, String id, Rating input) {
        rate(owner, id, input, null);
    }

    public void rate(Actor owner, String id, Rating input, Integer expectedVersion) {
        Session s = rateable(owner, id, true);
        require(expectedVersion == null || expectedVersion == s.version(), 409, "STATE_CHANGED");
        require(
                input.score() >= 1
                        && input.score() <= 5
                        && input.solved() != null
                        && Set.of("yes", "no", "soon").contains(input.solved())
                        && input.comment() != null
                        && input.comment().length() <= 1000,
                400,
                "INVALID_RATING");
        var saved = findRating(s.id());
        if (saved != null) {
            require(saved.equals(input), 409, "ALREADY_RATED");
            return;
        }
        require(routing.policy(owner.tenant(), s.brand()).csat(), 409, "CSAT_DISABLED");
        db.update(
                "INSERT INTO im_rating(session_id,score,solved,feedback,created_at)"
                        + " VALUES(?,?,?,?,?)",
                s.id(),
                input.score(),
                input.solved(),
                input.comment(),
                now());
        routing.audit(owner, s.brand(), "RATING", s.id());
    }
}
