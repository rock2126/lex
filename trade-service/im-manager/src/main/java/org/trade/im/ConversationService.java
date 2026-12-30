package org.trade.im;

import static org.trade.im.ImTypes.*;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Objects;

@Service
@Transactional
public class ConversationService {
    static final java.util.regex.Pattern DEPOSIT =
            java.util.regex.Pattern.compile(
                    "入金|充值|儲值|deposit|USDT|nạp tiền|setoran|ฝากเงิน",
                    java.util.regex.Pattern.CASE_INSENSITIVE
                            | java.util.regex.Pattern.UNICODE_CASE);
    private static final java.util.Set<String> HUMAN_REQUESTS =
            java.util.Set.of(
                    "人工",
                    "转人工",
                    "人工客服",
                    "轉人工",
                    "真人客服",
                    "human",
                    "agent",
                    "human agent",
                    "talk to a person",
                    "live agent",
                    "オペレーター",
                    "有人対応",
                    "nhân viên",
                    "gặp nhân viên",
                    "เจ้าหน้าที่",
                    "ติดต่อเจ้าหน้าที่",
                    "hubungi pegawai",
                    "hubungi petugas");
    private final JdbcTemplate db;
    private final ImIdentity identity;
    private final KnowledgeService knowledge;
    private final boolean aiEnabled;
    private final RoutingService routing;
    static final RowMapper<Session> SESSION =
            (r, i) ->
                    new Session(
                            r.getString("id"),
                            r.getString("brand"),
                            r.getString("kind"),
                            r.getString("customer"),
                            r.getString("peer"),
                            r.getString("state"),
                            r.getString("agent"),
                            r.getString("language"),
                            r.getInt("version"),
                            r.getLong("seq"),
                            r.getString("reason"),
                            r.getLong("updated_at"));
    private static final String MESSAGE_SELECT =
            """
            SELECT m.*, a.filename,a.media_type,a.file_size FROM im_message m
            LEFT JOIN im_attachment a ON a.session_id=m.session_id AND a.seq=m.seq
            """;

    private static Attachment attachment(java.sql.ResultSet row) throws java.sql.SQLException {
        String name = row.getString("filename");
        return name == null
                ? null
                : new Attachment(name, row.getString("media_type"), row.getInt("file_size"));
    }

    static final RowMapper<Message> MESSAGE =
            (r, i) ->
                    new Message(
                            r.getLong("seq"),
                            r.getString("author"),
                            r.getString("kind"),
                            r.getString("body"),
                            r.getLong("created_at"),
                            attachment(r));

    ConversationService(
            JdbcTemplate db,
            ImIdentity identity,
            KnowledgeService knowledge,
            @Value("${im.ai-enabled:true}") boolean aiEnabled,
            RoutingService routing) {
        this.routing = routing;
        this.db = db;
        this.identity = identity;
        this.knowledge = knowledge;
        this.aiEnabled = aiEnabled;
    }

    Session load(String tenant, String sessionId, boolean lock) {
        return db
                .query(
                        "SELECT * FROM im_session WHERE tenant=? AND id=?"
                                + (lock ? " FOR UPDATE" : ""),
                        SESSION,
                        tenant,
                        sessionId)
                .stream()
                .findFirst()
                .orElseThrow(() -> new Problem(404, "SESSION_NOT_FOUND"));
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Session open(Actor actor, String locale) {
        String requested = language(locale);
        Session session = create(actor, null, requested);
        if ("AI".equals(session.state()) && !brandAiEnabled(actor.tenant(), session.brand())) {
            session = load(actor.tenant(), session.id(), true);
            if ("AI".equals(session.state())) {
                handoff(actor, session, null);
                session = load(actor.tenant(), session.id(), false);
            }
        }
        return withLanguage(actor, session, locale);
    }

    private Session withLanguage(Actor actor, Session session, String locale) {
        if (actor.staff()
                || !"SUPPORT".equals(session.kind())
                || locale == null
                || locale.isBlank()
                || locale.equals(session.language())
                || !language(locale).equals(locale)) return session;
        db.update(
                "UPDATE im_session SET language=? WHERE tenant=? AND brand=? AND id=?"
                        + " AND customer=? AND kind='SUPPORT' AND active_key IS NOT NULL",
                locale,
                actor.tenant(),
                actor.brand(),
                session.id(),
                actor.id());
        return load(actor.tenant(), session.id(), true);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Session openGuest(String token, String locale) {
        return open(identity.guest(token, true), locale);
    }

    Session create(Actor actor, String peer, String locale) {
        boolean direct = peer != null;
        String key =
                direct
                        ? "dm:"
                                + String.join(
                                        "/",
                                        java.util.stream.Stream.of(actor.id(), peer)
                                                .sorted()
                                                .toList())
                        : "support:" + actor.id();
        if (direct) {
            db.update(
                    """
INSERT INTO im_session(id,tenant,brand,kind,customer,peer,active_key,state,language,updated_at)
VALUES(?,?,?,'DIRECT',?,?,?,'DIRECT',?,?) ON DUPLICATE KEY UPDATE active_key=im_session.active_key
""",
                    id(),
                    actor.tenant(),
                    actor.brand(),
                    actor.id(),
                    peer,
                    key,
                    locale,
                    now());
        } else {
            var existing =
                    db.query(
                            "SELECT * FROM im_session WHERE tenant=? AND brand=? AND active_key=?",
                            SESSION,
                            actor.tenant(),
                            actor.brand(),
                            key);
            if (!existing.isEmpty()) return resumeAutomaticQueue(actor, existing.get(0));
            if (db.queryForList(
                            "SELECT 1 FROM im_brand WHERE tenant=? AND brand=?",
                            Integer.class,
                            actor.tenant(),
                            actor.brand())
                    .isEmpty()) {
                db.update(
                        "INSERT INTO im_brand(tenant,brand,ai_enabled) VALUES(?,?,TRUE) ON"
                                + " DUPLICATE KEY UPDATE brand=im_brand.brand",
                        actor.tenant(),
                        actor.brand());
            }
            db.update(
                    """
INSERT INTO im_session(id,tenant,brand,kind,customer,active_key,state,language,updated_at)
VALUES(?,?,?,'SUPPORT',?,?,'AI',?,?)
ON DUPLICATE KEY UPDATE active_key=im_session.active_key
""",
                    id(),
                    actor.tenant(),
                    actor.brand(),
                    actor.id(),
                    key,
                    locale,
                    now());
        }
        return db.queryForObject(
                "SELECT * FROM im_session WHERE tenant=? AND brand=? AND active_key=? FOR UPDATE",
                SESSION,
                actor.tenant(),
                actor.brand(),
                key);
    }

    static final String CUSTOMER_LIST =
            """
SELECT s.*,
  COALESCE((SELECT LEFT(COALESCE(NULLIF(m.body,''),a.filename),200)
    FROM im_message m LEFT JOIN im_attachment a ON a.session_id=m.session_id AND a.seq=m.seq
    WHERE m.session_id=s.id AND m.kind<>'SYSTEM' ORDER BY m.seq DESC LIMIT 1),'') AS preview,
  COALESCE((SELECT LEFT(m.body,60) FROM im_message m WHERE m.session_id=s.id
    AND m.kind='USER' AND m.body<>'' ORDER BY m.seq LIMIT 1),'') AS subject,
  (SELECT COUNT(*) FROM im_message m WHERE m.session_id=s.id AND m.seq>COALESCE(r.read_seq,0)
    AND (m.kind IN ('AGENT','AI') OR (s.kind='DIRECT' AND m.kind='USER' AND m.author<>?))) AS unread
FROM im_session s LEFT JOIN im_reader r ON r.session_id=s.id AND r.actor=?
WHERE s.tenant=? AND s.brand=?
""";

    @Transactional(readOnly = true)
    public List<HistoryItem> list(Actor actor, long before, String cursor) {
        long time = before <= 0 ? Long.MAX_VALUE : before;
        String lastId = cursor == null ? "~" : cursor;
        return db.query(
                CUSTOMER_LIST
                        + """
 AND (s.customer=? OR s.peer=?)
 AND (s.updated_at<? OR (s.updated_at=? AND s.id<?)) ORDER BY s.updated_at DESC,s.id DESC LIMIT 50
""",
                (r, i) ->
                        new HistoryItem(
                                SESSION.mapRow(r, i),
                                r.getString("preview"),
                                r.getString("subject"),
                                r.getLong("unread")),
                actor.id(),
                actor.id(),
                actor.tenant(),
                actor.brand(),
                actor.id(),
                actor.id(),
                time,
                time,
                lastId);
    }

    public void heartbeat(Actor staff) {
        require(staff.staff(), 403, "DESK_FORBIDDEN");
        routing.heartbeat(staff);
        db.update(
                "UPDATE im_session SET agent_seen_at=? WHERE tenant=? AND state='HUMAN' AND agent=?"
                        + " AND (agent_seen_at IS NULL OR agent_seen_at<?)",
                now(),
                staff.tenant(),
                staff.id(),
                now() - 30000);
    }

    public List<Session> desk(Actor staff, String tab, long before, String cursor) {
        heartbeat(staff);
        String filter =
                switch (text(tab, 16)) {
                    case "waiting" ->
                            "state='WAITING' AND reason IS NOT NULL AND reason NOT IN"
                                + " ('NO_KNOWLEDGE','AI_UNAVAILABLE','AI_DISABLED','AI_BUSY','ATTACHMENT_REVIEW')";
                    case "mine" -> "state='HUMAN' AND agent=?";
                    case "active" -> {
                        require(staff.supervisor(), 403, "DESK_FORBIDDEN");
                        yield "state<>'CLOSED'";
                    }
                    case "history" ->
                            staff.supervisor() ? "state='CLOSED'" : "state='CLOSED' AND agent=?";
                    default -> throw new Problem(400, "INVALID_TAB");
                };
        var args = new java.util.ArrayList<Object>();
        args.add(staff.tenant());
        if (!staff.supervisor()) {
            filter =
                    "(brand='default' OR EXISTS (SELECT 1 FROM im_queue_agent q WHERE"
                        + " q.tenant=im_session.tenant AND q.brand=im_session.brand AND q.actor=?))"
                        + " AND "
                            + filter;
            args.add(staff.id());
        }
        if (tab.equals("mine") || tab.equals("history") && !staff.supervisor())
            args.add(staff.id());
        long time = before <= 0 ? Long.MAX_VALUE : before;
        args.add(time);
        args.add(time);
        args.add(cursor == null ? "~" : cursor);
        return db.query(
                "SELECT * FROM im_session WHERE tenant=? AND kind='SUPPORT' AND "
                        + filter
                        + " AND (updated_at<? OR (updated_at=? AND id<?)) ORDER BY updated_at"
                        + " DESC,id DESC LIMIT 50",
                SESSION,
                args.toArray());
    }

    // Only queues created automatically by older releases may be resumed on customer activity.
    private Session resumeAutomaticQueue(Actor actor, Session current) {
        if (actor.staff() || !automaticQueue(current)) return current;
        Session locked = load(actor.tenant(), current.id(), true);
        if (automaticQueue(locked)) {
            change(locked, "AI", null, "AI_RESUMED", "system");
            return load(actor.tenant(), current.id(), false);
        }
        return locked;
    }

    private boolean automaticQueue(Session s) {
        return s.state().equals("WAITING")
                && (s.reason() == null
                        || java.util.Set.of(
                                        "NO_KNOWLEDGE",
                                        "AI_UNAVAILABLE",
                                        "AI_DISABLED",
                                        "AI_BUSY",
                                        "ATTACHMENT_REVIEW")
                                .contains(s.reason()));
    }

    static boolean requestsHuman(String message) {
        String clean =
                message.strip().toLowerCase(java.util.Locale.ROOT).replaceAll("[。.!！?？]+$", "");
        int boundary =
                Math.max(
                        Math.max(clean.lastIndexOf('，'), clean.lastIndexOf(',')),
                        Math.max(clean.lastIndexOf('。'), clean.lastIndexOf('\n')));
        if (boundary >= 0) clean = clean.substring(boundary + 1).strip();
        return HUMAN_REQUESTS.contains(clean)
                || clean.matches("(我要|我想要|我需要)(一位|一个|一個)?(人工|真人)(客服|坐席|服务|服務)?")
                || clean.matches(
                        "(请|請|麻烦|麻煩|我要|我想|我需要|帮我|幫我){0,6}(转接|轉接|转|轉|联系|聯繫|找|接入)(一下|一位|个|個)?(人工|真人)(客服|坐席|服务|服務)?(谢谢|謝謝|吗|嗎)?")
                || clean.matches(
                        "(please )?(connect me to|transfer me to|i (want|need) to (speak|talk) to)"
                                + " (a |an )?(human|person|live agent|human agent)");
    }

    void unavailable(Session s) {
        append(
                s,
                "system",
                "SYSTEM",
                id(),
                switch (s.language()) {
                    case "zh-CN", "zh" -> "AI 暂时无法回答，请稍后再发一次，或点击「转人工」。";
                    case "zh-TW" -> "AI 暫時無法回答，請稍後再試或轉接人工客服。";
                    case "ja-JP" -> "現在AIは応答できません。後でもう一度試すか、担当者にお問い合わせください。";
                    case "id-ID" -> "AI sedang tidak tersedia. Coba lagi nanti atau hubungi agen.";
                    case "ms-MY" -> "AI tidak tersedia buat masa ini. Cuba lagi atau hubungi ejen.";
                    case "th-TH" -> "AI ไม่พร้อมตอบในขณะนี้ โปรดลองอีกครั้งหรือติดต่อเจ้าหน้าที่";
                    case "vi-VN" ->
                            "AI tạm thời không thể trả lời. Hãy thử lại hoặc liên hệ nhân viên.";
                    default ->
                            "AI is temporarily unavailable. Please try again or request a person.";
                });
    }

    void checkRead(Actor actor, Session s) {
        if (actor.staff()) {
            require(inQueue(actor, s), 403, "QUEUE_FORBIDDEN");
            require(
                    s.kind().equals("SUPPORT")
                            && (actor.supervisor()
                                    || actor.id().equals(s.agent())
                                    || s.state().equals("WAITING")),
                    403,
                    "SESSION_FORBIDDEN");
        } else
            require(
                    s.brand().equals(actor.brand()) && s.participant(actor.id()),
                    403,
                    "SESSION_FORBIDDEN");
    }

    @Transactional(
            propagation = org.springframework.transaction.annotation.Propagation.SUPPORTS,
            readOnly = true)
    public ThreadView participantThread(Actor actor, String id, long after) {
        require(!actor.staff(), 403, "SESSION_FORBIDDEN");
        return db.query(
                """
SELECT s.*, m.seq AS message_seq,m.kind AS message_kind,m.author,m.body,m.created_at,a.filename,a.media_type,a.file_size,
    sender.public_name AS author_name,ag.public_name AS assignee_name,
    md.snoozed_until,COALESCE(r.read_seq,0) AS own_read,
    COALESCE((SELECT MAX(other.read_seq) FROM im_reader other
        WHERE other.session_id=s.id AND other.actor<>?),0) AS other_read
FROM im_session s LEFT JOIN im_reader r ON r.session_id=s.id AND r.actor=?
    LEFT JOIN im_staff_alias ag ON ag.tenant=s.tenant AND ag.brand=s.brand AND ag.actor=s.agent
    LEFT JOIN im_session_metadata md ON md.session_id=s.id
    LEFT JOIN im_message m ON m.session_id=s.id AND m.seq>?
    LEFT JOIN im_attachment a ON a.session_id=m.session_id AND a.seq=m.seq
    LEFT JOIN im_staff_alias sender ON m.kind='AGENT' AND sender.tenant=s.tenant AND sender.brand=s.brand AND sender.actor=m.author
WHERE s.id=? AND s.tenant=? AND s.brand=? AND (s.customer=? OR s.peer=?)
ORDER BY m.seq LIMIT 100
""",
                rs -> {
                    if (!rs.next()) throw new Problem(404, "SESSION_NOT_FOUND");
                    Session session = SESSION.mapRow(rs, 0);
                    String name = display(rs.getString("assignee_name"), "");
                    long until = rs.getLong("snoozed_until");
                    long own = rs.getLong("own_read"), other = rs.getLong("other_read");
                    var messages = new java.util.ArrayList<Message>();
                    do {
                        if (rs.getObject("message_seq") != null)
                            messages.add(
                                    new Message(
                                            rs.getLong("message_seq"),
                                            rs.getString("author"),
                                            rs.getString("message_kind"),
                                            rs.getString("body"),
                                            rs.getLong("created_at"),
                                            attachment(rs),
                                            display(rs.getString("author_name"), "")));
                    } while (rs.next());
                    return new ThreadView(
                            session, messages, own, other, name, "", until > now() ? until : 0);
                },
                actor.id(),
                actor.id(),
                Math.max(0, after),
                id,
                actor.tenant(),
                actor.brand(),
                actor.id(),
                actor.id());
    }

    public ThreadView thread(Actor actor, String sessionId, long after) {
        if (!actor.staff()) return participantThread(actor, sessionId, after);
        Session s = load(actor.tenant(), sessionId, false);
        checkRead(actor, s);
        List<Message> messages =
                db.query(
                        """
SELECT m.*,a.filename,a.media_type,a.file_size,u.name AS author_name
FROM im_message m
LEFT JOIN im_attachment a ON a.session_id=m.session_id AND a.seq=m.seq
LEFT JOIN blade_user u ON u.tenant_id=? AND u.is_deleted=0
  AND u.id=CASE WHEN m.kind='AGENT' THEN CAST(SUBSTRING(m.author,3) AS DECIMAL(20,0)) END
WHERE m.session_id=? AND m.seq>? ORDER BY m.seq LIMIT 100
""",
                        (r, i) ->
                                new Message(
                                        r.getLong("seq"),
                                        r.getString("author"),
                                        r.getString("kind"),
                                        r.getString("body"),
                                        r.getLong("created_at"),
                                        attachment(r),
                                        display(r.getString("author_name"), "")),
                        actor.tenant(),
                        s.id(),
                        Math.max(0, after));
        Long own =
                db.queryForObject(
                        "SELECT COALESCE(MAX(read_seq),0) FROM im_reader WHERE session_id=? AND"
                                + " actor=?",
                        Long.class,
                        s.id(),
                        actor.id());
        Long other =
                actor.staff()
                        ? db.queryForObject(
                                "SELECT COALESCE(MAX(read_seq),0) FROM im_reader WHERE session_id=?"
                                        + " AND actor=?",
                                Long.class,
                                s.id(),
                                s.customer())
                        : db.queryForObject(
                                "SELECT COALESCE(MAX(read_seq),0) FROM im_reader WHERE session_id=?"
                                        + " AND actor<>?",
                                Long.class,
                                s.id(),
                                actor.id());
        if (actor.staff() && actor.id().equals(s.agent()) && s.state().equals("HUMAN"))
            db.update(
                    "UPDATE im_session SET agent_seen_at=? WHERE id=? AND agent=? AND state='HUMAN'"
                            + " AND (agent_seen_at IS NULL OR agent_seen_at<?)",
                    now(),
                    s.id(),
                    actor.id(),
                    now() - 30000);
        return new ThreadView(s, messages, own, other, "", "", snoozedUntil(s));
    }

    private long snoozedUntil(Session s) {
        return db.queryForObject(
                "SELECT COALESCE(MAX(snoozed_until),0) FROM im_session_metadata WHERE session_id=?"
                        + " AND snoozed_until>?",
                Long.class,
                s.id(),
                now());
    }

    public void read(Actor actor, String sessionId, long seq) {
        Session s = load(actor.tenant(), sessionId, true);
        checkRead(actor, s);
        if (actor.staff() && !actor.id().equals(s.agent())) return;
        require(seq >= 0 && seq <= s.seq(), 400, "INVALID_CURSOR");
        db.update(
                """
                INSERT INTO im_reader(session_id,actor,read_seq) VALUES(?,?,?)
                ON DUPLICATE KEY UPDATE read_seq=GREATEST(read_seq,?)
                """,
                s.id(),
                actor.id(),
                seq,
                seq);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Message send(Actor actor, String sessionId, String clientId, String body) {
        return send(actor, sessionId, clientId, body, null);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Message send(
            Actor actor, String sessionId, String clientId, String body, ImUpload upload) {
        return send(actor, sessionId, clientId, body, upload, null);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Message send(
            Actor actor,
            String sessionId,
            String clientId,
            String body,
            ImUpload upload,
            String locale) {
        body = upload != null && (body == null || body.isBlank()) ? "" : text(body, 4000);
        require(
                clientId != null && clientId.matches("[a-zA-Z0-9_-]{1,64}"),
                400,
                "INVALID_MESSAGE_ID");
        Session s = load(actor.tenant(), sessionId, true);
        checkRead(actor, s);
        List<Message> prior =
                db.query(
                        MESSAGE_SELECT + " WHERE m.session_id=? AND m.author=? AND m.client_id=?",
                        MESSAGE,
                        s.id(),
                        actor.id(),
                        clientId);
        if (!prior.isEmpty()) {
            Message saved = prior.get(0);
            require(
                    saved.body().equals(body)
                            && Objects.equals(
                                    saved.attachment(), upload == null ? null : upload.info()),
                    409,
                    "ID_ALREADY_USED");
            if (upload != null) {
                String digest =
                        db.queryForObject(
                                "SELECT sha256 FROM im_attachment WHERE session_id=? AND seq=?",
                                String.class,
                                s.id(),
                                saved.seq());
                require(upload.digest().equals(digest), 409, "ID_ALREADY_USED");
            }
            return prior.get(0);
        }
        require(!s.state().equals("CLOSED"), 409, "SESSION_CLOSED");
        if (actor.staff()) {
            require(
                    s.state().equals("HUMAN") && actor.id().equals(s.agent()),
                    403,
                    "CLAIM_REQUIRED");
            require(snoozedUntil(s) == 0, 409, "SESSION_SNOOZED");
        }
        if (s.kind().equals("DIRECT"))
            require(!blocked(actor.tenant(), s.customer(), s.peer()), 403, "CONTACT_BLOCKED");
        identity.limit("send:" + actor.tenant() + ":" + actor.id(), 60);
        s = withLanguage(actor, s, locale);
        if (!actor.staff() && s.kind().equals("SUPPORT")) resumeSnoozed(s);
        s = resumeAutomaticQueue(actor, s);
        Message m = append(s, actor.id(), actor.staff() ? "AGENT" : "USER", clientId, body);
        if (upload != null) {
            Attachment file = upload.info();
            db.update(
                    "INSERT INTO"
                        + " im_attachment(session_id,seq,filename,media_type,file_size,sha256,content)"
                        + " VALUES(?,?,?,?,?,?,?)",
                    s.id(),
                    m.seq(),
                    file.name(),
                    file.mediaType(),
                    file.size(),
                    upload.digest(),
                    upload.bytes());
            m = new Message(m.seq(), m.author(), m.kind(), m.body(), m.createdAt(), file);
        }
        if (!actor.staff() && "SUPPORT".equals(s.kind()) && DEPOSIT.matcher(body).find())
            routing.markDeposit(s);
        if (s.state().equals("AI") && !actor.staff()) {
            if (requestsHuman(body) || !brandAiEnabled(actor.tenant(), s.brand()))
                handoff(actor, load(actor.tenant(), s.id(), false), null);
            else if (upload != null && body.isBlank()) {
                append(
                        load(actor.tenant(), s.id(), false),
                        "ai",
                        "AI",
                        "attachment_" + m.seq(),
                        switch (s.language()) {
                            case "zh-CN", "zh" -> "已收到附件，请用文字说明需要我帮您解决什么问题。";
                            case "zh-TW" -> "已收到附件，請用文字說明您需要什麼協助。";
                            case "ja-JP" -> "添付ファイルを受け取りました。ご用件を文章でお知らせください。";
                            case "id-ID" ->
                                    "Lampiran diterima. Jelaskan bantuan yang Anda perlukan melalui"
                                            + " pesan.";
                            case "ms-MY" ->
                                    "Lampiran diterima. Nyatakan bantuan yang anda perlukan dalam"
                                            + " mesej.";
                            case "th-TH" ->
                                    "ได้รับไฟล์แนบแล้ว โปรดพิมพ์ข้อความอธิบายสิ่งที่ต้องการให้ช่วย";
                            case "vi-VN" ->
                                    "Đã nhận tệp đính kèm. Hãy nhắn tin mô tả vấn đề bạn cần hỗ"
                                            + " trợ.";
                            default ->
                                    "Attachment received. What would you like help with? Please"
                                            + " describe it in a message.";
                        });
            } else if (aiEnabled) {
                var exact = knowledge.exact(actor.tenant(), s.brand(), s.language(), body);
                if (exact.isPresent()) {
                    Faq faq = exact.get();
                    append(
                            s,
                            m.seq() + 1,
                            "ai",
                            "AI",
                            faq.id() + "_" + faq.revision() + "_" + m.seq(),
                            faq.answer());
                } else {
                    enqueue(s, "AI", m.seq());
                }
            } else {
                unavailable(load(actor.tenant(), s.id(), false));
            }
        }
        return m;
    }

    record Download(String filename, String mediaType, byte[] data) {}

    @Transactional(readOnly = true)
    public Download download(Actor actor, String sessionId, long seq) {
        checkRead(actor, load(actor.tenant(), sessionId, false));
        return db
                .query(
                        "SELECT filename,media_type,content FROM im_attachment WHERE session_id=?"
                                + " AND seq=?",
                        (r, i) -> new Download(r.getString(1), r.getString(2), r.getBytes(3)),
                        sessionId,
                        seq)
                .stream()
                .findFirst()
                .orElseThrow(() -> new Problem(404, "FILE_NOT_FOUND"));
    }

    Message append(Session s, String author, String kind, String clientId, String body) {
        return append(s, s.seq() + 1, author, kind, clientId, body);
    }

    private Message append(
            Session s, long seq, String author, String kind, String clientId, String body) {
        long time = now();
        db.update(
                "INSERT INTO im_message(session_id,seq,author,kind,client_id,body,created_at)"
                        + " VALUES(?,?,?,?,?,?,?)",
                s.id(),
                seq,
                author,
                kind,
                clientId,
                body,
                time);
        db.update("UPDATE im_session SET seq=?,updated_at=? WHERE id=?", seq, time, s.id());
        enqueue(s, "PUSH", seq);
        return new Message(seq, author, kind, body, time);
    }

    void enqueue(Session s, String kind, long seq) {
        db.update(
                "INSERT INTO im_work(id,session_id,kind,seq,version,available_at)"
                        + " VALUES(?,?,?,?,?,?)",
                id(),
                s.id(),
                kind,
                seq,
                s.version(),
                now());
    }

    @Transactional(readOnly = true)
    public List<TransferTarget> transferTargets(Actor staff, String sessionId, String keyword) {
        Session s = load(staff.tenant(), sessionId, false);
        require(staff.staff() && inQueue(staff, s), 403, "SESSION_FORBIDDEN");
        require(s.kind().equals("SUPPORT"), 409, "SUPPORT_ONLY");
        require(canTransfer(staff, s), 403, "CLAIM_REQUIRED");
        require(keyword.length() <= 128, 400, "INVALID_INPUT");
        return identity.transferTargets(staff.tenant(), s, keyword.strip(), null);
    }

    private boolean canTransfer(Actor staff, Session s) {
        return canManage(staff, s)
                && ("HUMAN".equals(s.state())
                        || (staff.supervisor()
                                && (("WAITING".equals(s.state()) && !automaticQueue(s))
                                        || ("AI".equals(s.state()) && s.seq() > 0))));
    }

    private void handoff(Actor actor, Session s, String target) {
        String agent = routing.recipient(actor, s, target);
        change(s, "WAITING", null, "USER_REQUEST", actor.id());
        if (agent != null) {
            change(load(actor.tenant(), s.id(), false), "HUMAN", agent, "CLAIMED", "system");
            routing.audit(actor, s.brand(), "AUTO_ASSIGNED", agent);
        }
    }

    boolean canManage(Actor actor, Session s) {
        return actor.staff() && (actor.supervisor() || actor.id().equals(s.agent()));
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Session action(
            Actor actor, String sessionId, String action, int expected, String target) {
        return action(actor, sessionId, action, expected, target, null);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Session action(
            Actor actor,
            String sessionId,
            String action,
            int expected,
            String target,
            String requestedTeam) {
        Session s = load(actor.tenant(), sessionId, true);
        require(s.kind().equals("SUPPORT"), 409, "SUPPORT_ONLY");
        require(
                actor.staff()
                        ? inQueue(actor, s, "claim".equals(action) || "claimOnline".equals(action))
                        : s.brand().equals(actor.brand()) && s.customer().equals(actor.id()),
                403,
                "SESSION_FORBIDDEN");
        require(
                s.version() == expected && (action.equals("reopen") || !s.state().equals("CLOSED")),
                409,
                "STATE_CHANGED");
        boolean owner = canManage(actor, s);
        switch (action) {
            case "handoff" -> {
                require(!actor.staff() && s.state().equals("AI"), 409, "STATE_CHANGED");
                handoff(actor, s, target);
            }
            case "takeover", "takeoverOnline" -> {
                require(actor.staff() && actor.supervisor(), 403, "SUPERVISOR_REQUIRED");
                require(
                        (s.state().equals("HUMAN") && !actor.id().equals(s.agent()))
                                || ("AI".equals(s.state()) && s.seq() > 0),
                        409,
                        "STATE_CHANGED");
                acceptConversation(actor, s, action.equals("takeoverOnline"));
            }
            case "reopen" -> {
                require(owner, 403, "CLAIM_REQUIRED");
                require(s.state().equals("CLOSED"), 409, "STATE_CHANGED");
                try {
                    db.update(
                            "UPDATE im_session SET active_key=? WHERE id=?",
                            "support:" + s.customer(),
                            s.id());
                } catch (org.springframework.dao.DuplicateKeyException conflict) {
                    throw new Problem(409, "ACTIVE_SESSION_EXISTS");
                }
                archiveResolution(s.id());
                change(s, "WAITING", null, "REOPENED", actor.id());
            }
            case "claim", "claimOnline" -> {
                require(
                        actor.staff() && s.state().equals("WAITING") && !automaticQueue(s),
                        409,
                        "CLAIM_UNAVAILABLE");
                acceptConversation(actor, s, action.equals("claimOnline"));
            }
            case "transfer" -> {
                require(canTransfer(actor, s), 403, "CLAIM_REQUIRED");
                require(target != null && target.matches("[1-9][0-9]{0,18}"), 400, "INVALID_AGENT");
                routing.lockBrand(actor.tenant(), s.brand());
                var next =
                        identity.transferTargets(actor.tenant(), s, "", target).stream()
                                .findFirst()
                                .orElseThrow(() -> new Problem(400, "INVALID_AGENT"));
                require(next.available(), 409, "AGENT_UNAVAILABLE");
                routing.setTeam(
                        s,
                        requestedTeam == null
                                ? next.team()
                                : routing.requireTeam(actor.tenant(), s.brand(), requestedTeam));
                change(s, "HUMAN", "u:" + target, "TRANSFERRED", actor.id());
            }
            case "queue" -> {
                require(canTransfer(actor, s), 403, "CLAIM_REQUIRED");
                if (target != null && !target.isBlank()) {
                    routing.setTeam(s, routing.requireTeam(actor.tenant(), s.brand(), target));
                } else require("HUMAN".equals(s.state()), 409, "STATE_CHANGED");
                change(s, "WAITING", null, "REQUEUED", actor.id());
            }
            case "ai" -> {
                require(owner && s.state().equals("HUMAN"), 403, "CLAIM_REQUIRED");
                require(aiEnabled(actor.tenant(), s.brand()), 409, "AI_DISABLED");
                change(s, "AI", null, "AI_RESUMED", actor.id());
            }
            case "close" -> {
                require(!actor.staff() || owner, 403, "CLAIM_REQUIRED");
                if (actor.staff() && target != null && !target.isBlank()) {
                    String resolution = text(target, 128);
                    db.update(
                            """
                            INSERT INTO im_session_metadata(session_id,resolution) VALUES(?,?)
                            ON DUPLICATE KEY UPDATE resolution=?
                            """,
                            s.id(),
                            resolution,
                            resolution);
                }
                change(s, "CLOSED", s.agent(), "CLOSED", actor.id());
            }
            default -> throw new Problem(400, "INVALID_ACTION");
        }
        return load(actor.tenant(), s.id(), false);
    }

    private void acceptConversation(Actor actor, Session s, boolean goOnline) {
        require(snoozedUntil(s) == 0, 409, "SESSION_SNOOZED");
        routing.requireAvailable(actor, s, goOnline);
        change(s, "HUMAN", actor.id(), "CLAIMED", actor.id());
    }

    private void archiveResolution(String sessionId) {
        int copied =
                db.update(
                        """
INSERT INTO im_resolution_archive(session_id,closed_version,agent,resolution,closed_at,score,solved,feedback,rated_at)
SELECT s.id,s.version,s.agent,COALESCE(md.resolution,''),s.updated_at,r.score,r.solved,r.feedback,r.created_at
FROM im_session s LEFT JOIN im_session_metadata md ON md.session_id=s.id
LEFT JOIN im_rating r ON r.session_id=s.id
WHERE s.id=? AND s.state='CLOSED'
""",
                        sessionId);
        require(copied == 1, 409, "STATE_CHANGED");
        db.update("DELETE FROM im_rating WHERE session_id=?", sessionId);
        db.update("UPDATE im_session_metadata SET resolution='' WHERE session_id=?", sessionId);
    }

    boolean aiEnabled(String tenant, String brand) {
        return aiEnabled && brandAiEnabled(tenant, brand);
    }

    private boolean brandAiEnabled(String tenant, String brand) {
        return db
                .queryForList(
                        "SELECT ai_enabled FROM im_brand WHERE tenant=? AND brand=?",
                        Boolean.class,
                        tenant,
                        brand)
                .stream()
                .findFirst()
                .orElse(true);
    }

    private boolean inQueue(Actor staff, Session s) {
        return inQueue(staff, s, false);
    }

    private boolean inQueue(Actor staff, Session s, boolean lockMembership) {
        if (staff.supervisor() || "default".equals(s.brand())) return true;
        return !db.queryForList(
                        "SELECT actor FROM im_queue_agent WHERE tenant=? AND brand=? AND actor=?"
                                + (lockMembership ? " FOR UPDATE" : ""),
                        String.class,
                        staff.tenant(),
                        s.brand(),
                        staff.id())
                .isEmpty();
    }

    public void configure(Actor staff, String brand, boolean enabled) {
        require(staff.supervisor(), 403, "SUPERVISOR_REQUIRED");
        require(brand != null && brand.matches("[a-zA-Z0-9_-]{1,32}"), 400, "INVALID_BRAND");
        db.update(
                "INSERT INTO im_brand(tenant,brand,ai_enabled) VALUES(?,?,?) ON DUPLICATE KEY"
                        + " UPDATE ai_enabled=?",
                staff.tenant(),
                brand,
                enabled,
                enabled);
        routing.audit(staff, brand, enabled ? "AI_ENABLED" : "AI_DISABLED", brand);
    }

    public void grantQueue(Actor staff, String brand, String userId, boolean grant) {
        require(staff.supervisor(), 403, "SUPERVISOR_REQUIRED");
        require(
                brand != null && brand.matches("[a-zA-Z0-9_-]{1,32}") && !brand.equals("default"),
                400,
                "INVALID_BRAND");
        require(userId != null && userId.matches("[0-9]{1,19}"), 400, "INVALID_AGENT");
        routing.audit(staff, brand, grant ? "QUEUE_GRANTED" : "QUEUE_REVOKED", "u:" + userId);
        if (grant) {
            require(staffExists(staff.tenant(), userId), 400, "INVALID_AGENT");
            db.update(
                    "INSERT INTO im_queue_agent(tenant,brand,actor) VALUES(?,?,?) ON DUPLICATE KEY"
                            + " UPDATE actor=im_queue_agent.actor",
                    staff.tenant(),
                    brand,
                    "u:" + userId);
        } else {
            db.update(
                    "DELETE FROM im_queue_agent WHERE tenant=? AND brand=? AND actor=?",
                    staff.tenant(),
                    brand,
                    "u:" + userId);
            for (Session s :
                    db.query(
                            "SELECT * FROM im_session WHERE tenant=? AND brand=? AND state='HUMAN'"
                                    + " AND agent=? FOR UPDATE",
                            SESSION,
                            staff.tenant(),
                            brand,
                            "u:" + userId)) change(s, "WAITING", null, "REQUEUED", staff.id());
        }
    }

    boolean staffExists(String tenant, String userId) {
        return identity.deskLevel(tenant, userId, null) > 0;
    }

    void resumeSnoozed(Session s) {
        db.update(
                "UPDATE im_session_metadata SET snoozed_until=0 WHERE session_id=? AND"
                        + " snoozed_until>0",
                s.id());
    }

    void change(Session s, String state, String agent, String reason, String actor) {
        resumeSnoozed(s);
        db.update(
                """
                UPDATE im_session SET state=?,agent=?,reason=?,version=version+1,agent_seen_at=?,
                active_key=CASE WHEN ?='CLOSED' THEN NULL ELSE active_key END WHERE id=?
                """,
                state,
                agent,
                reason,
                now(),
                state,
                s.id());
        routing.transition(s, actor, reason);
        append(s, actor, "SYSTEM", id(), reason);
    }

    boolean blocked(String tenant, String a, String b) {
        return db.queryForObject(
                        "SELECT count(*) FROM im_block WHERE tenant=? AND ((actor=? AND peer=?) OR"
                                + " (actor=? AND peer=?))",
                        Integer.class,
                        tenant,
                        a,
                        b,
                        b,
                        a)
                > 0;
    }

    public void claimGuest(Actor actor, String token) {
        Actor guest = identity.guest(token);
        require(
                actor.tenant().equals(guest.tenant()) && actor.brand().equals(guest.brand()),
                403,
                "SESSION_FORBIDDEN");
        require(
                db.update("DELETE FROM im_guest WHERE digest=?", ImIdentity.digest(token)) == 1,
                409,
                "STATE_CHANGED");
        // Keep an existing signed-in conversation and the guest transcript independently
        // accessible.
        for (Session s :
                db.query(
                        "SELECT * FROM im_session WHERE tenant=? AND customer=? FOR UPDATE",
                        SESSION,
                        guest.tenant(),
                        guest.id())) {
            if (!s.state().equals("CLOSED")) change(s, "CLOSED", s.agent(), "LINKED", actor.id());
            db.update("UPDATE im_session SET customer=? WHERE id=?", actor.id(), s.id());
            db.update(
                    "UPDATE im_reader SET actor=? WHERE session_id=? AND actor=?",
                    actor.id(),
                    s.id(),
                    guest.id());
        }
    }

    public String invite(Actor actor) {
        require(!actor.guest() && !actor.staff(), 403, "LOGIN_REQUIRED");
        identity.limit("invite:" + actor.tenant() + ":" + actor.id(), 10);
        String code = id();
        db.update(
                "INSERT INTO im_invite(digest,tenant,brand,inviter,expires_at) VALUES(?,?,?,?,?)",
                ImIdentity.digest(code),
                actor.tenant(),
                actor.brand(),
                actor.id(),
                now() + 600000);
        return code;
    }

    public Session accept(Actor actor, String code, String locale) {
        require(!actor.guest() && !actor.staff(), 403, "LOGIN_REQUIRED");
        String key = ImIdentity.digest(text(code, 64));
        List<String> peers =
                db.queryForList(
                        "SELECT inviter FROM im_invite WHERE digest=? AND tenant=? AND brand=? AND"
                                + " expires_at>? FOR UPDATE",
                        String.class,
                        key,
                        actor.tenant(),
                        actor.brand(),
                        now());
        require(!peers.isEmpty(), 404, "INVITE_EXPIRED");
        String peer = peers.get(0);
        require(
                !Objects.equals(peer, actor.id()) && !blocked(actor.tenant(), actor.id(), peer),
                403,
                "INVALID_CONTACT");
        db.update("DELETE FROM im_invite WHERE digest=?", key);
        return create(actor, peer, language(locale));
    }

    public void block(Actor actor, String sessionId, boolean blocked) {
        Session s = load(actor.tenant(), sessionId, true);
        require(
                s.kind().equals("DIRECT")
                        && s.brand().equals(actor.brand())
                        && s.participant(actor.id()),
                403,
                "SESSION_FORBIDDEN");
        String peer = s.customer().equals(actor.id()) ? s.peer() : s.customer();
        if (blocked)
            db.update(
                    "INSERT INTO im_block(tenant,actor,peer) VALUES(?,?,?) ON DUPLICATE KEY UPDATE"
                            + " peer=im_block.peer",
                    actor.tenant(),
                    actor.id(),
                    peer);
        else
            db.update(
                    "DELETE FROM im_block WHERE tenant=? AND actor=? AND peer=?",
                    actor.tenant(),
                    actor.id(),
                    peer);
    }
}
