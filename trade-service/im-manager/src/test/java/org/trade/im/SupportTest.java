package org.trade.im;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.trade.im.ImTypes.*;

import com.fasterxml.jackson.databind.ObjectMapper;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.List;
import java.util.concurrent.*;

public class SupportTest {
    public static int findInSet(String target, String list) {
        return list == null ? 0 : List.of(list.split(",")).indexOf(target) + 1;
    }

    final Actor customer = new Actor("one", "u:11", false, false);
    final Actor staff = new Actor("one", "u:21", true, false);
    final Actor rival = new Actor("one", "u:23", true, false);
    final Actor admin = new Actor("one", "u:25", true, true);
    final Actor stranger = new Actor("two", "u:25", true, true);
    JdbcTemplate db;
    TransactionTemplate tx;
    ImIdentity identity;
    KnowledgeService faq;
    ConversationService chats;
    SupportService support;
    RoutingService routing;

    @BeforeEach
    void setup() {
        var ds =
                new DriverManagerDataSource(
                        "jdbc:h2:mem:"
                                + id()
                                + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
                        "sa",
                        "");
        new ResourceDatabasePopulator(new ClassPathResource("db/im-schema.sql")).execute(ds);
        db = new JdbcTemplate(ds);
        db.execute(
                "CREATE TABLE blade_user(id BIGINT,tenant_id VARCHAR(32),name"
                        + " VARCHAR(64),is_deleted INT)");
        db.update(
                "INSERT INTO blade_user"
                        + " VALUES(11,'one','River',0),(21,'one','Alex',0),(23,'two','Foreign',0)");
        db.execute(
                "ALTER TABLE blade_user ADD (account VARCHAR(100), email VARCHAR(100), phone"
                        + " VARCHAR(32),real_name VARCHAR(128))");
        db.execute("ALTER TABLE blade_user ADD (status INT DEFAULT 1,role_id VARCHAR(128))");
        db.execute(
                "CREATE TABLE blade_role(id BIGINT,tenant_id VARCHAR(32),role_alias"
                        + " VARCHAR(64),is_deleted INT)");
        db.execute("CREATE TABLE blade_menu(id BIGINT,code VARCHAR(128),is_deleted INT)");
        db.execute("CREATE TABLE blade_role_menu(role_id BIGINT,menu_id BIGINT)");
        db.execute("CREATE ALIAS FIND_IN_SET FOR 'org.trade.im.SupportTest.findInSet'");
        db.update(
                "INSERT INTO blade_role VALUES (1,'one','administrator',0),(2,'one','support',0)");
        db.update("INSERT INTO blade_menu VALUES(1,'msg:im-desk',0)");
        db.update("INSERT INTO blade_role_menu VALUES(2,1)");
        db.update(
                "INSERT INTO blade_user(id,tenant_id,name,is_deleted,role_id)"
                        + " VALUES(25,'one','Boss',0,'1'),(23,'one','Casey',0,'2')");
        db.update("UPDATE blade_user SET role_id='2' WHERE id=21");
        tx = new TransactionTemplate(new DataSourceTransactionManager(ds));
        identity = new ImIdentity(db, new ImSites(new ObjectMapper(), "", "one"));
        faq = new KnowledgeService(db, new ObjectMapper(), "", "");
        routing = new RoutingService(db);
        chats = new ConversationService(db, identity, faq, true, routing);
        support = new SupportService(db, chats, routing);
    }

    private Session claim(Actor user, Actor agent) {
        return tx.execute(
                status -> {
                    String id = chats.open(user, "en-US").id();
                    chats.action(user, id, "handoff", 0, null);
                    return chats.action(agent, id, "claim", 1, null);
                });
    }

    private List<InboxItem> inbox(Actor user, String tab) {
        return support.inbox(user, tab, "", "", 0, null, "");
    }

    @Test
    void unansweredClockSurvivesClaimAndReadUntilAReplyAndResetsOnNewMessages() {
        String id = chats.open(customer, "en-US").id();
        chats.send(customer, id, "m1", "agent");
        db.update("UPDATE im_message SET created_at=1 WHERE session_id=? AND seq=1", id);
        assertEquals(1, inbox(staff, "waiting").get(0).waitingSince());
        assertEquals(1, support.overview(staff).waiting());
        assertThrows(Problem.class, () -> support.note(staff, id, "n1", "pending"));
        chats.action(staff, id, "claim", 1, null);
        chats.send(customer, id, "m2", "Please help");
        var active = inbox(staff, "mine").get(0);
        assertEquals("River", active.customerName());
        assertEquals("Alex", active.agentName());
        assertEquals(2, active.unread());
        assertEquals("Please help", active.preview());
        assertEquals(1, active.waitingSince());
        assertEquals(List.of(active), support.inbox(staff, "all", "agent", "normal", 0, null, ""));
        assertEquals(List.of(active), support.inbox(staff, "all", id, "", 0, null, ""));
        var overview = support.overview(staff);
        assertEquals(1, overview.mine());
        assertEquals(1, overview.unanswered());
        assertEquals(1, overview.overdue());
        assertEquals(1, support.monitor(staff).alerts().size());
        assertTrue(overview.agents().isEmpty());
        assertEquals(
                List.of(
                        new AgentLoad(
                                staff.id(), "Alex", 1, 1, 0, "default", "general", "offline", 5)),
                support.overview(admin).agents());
        chats.read(staff, id, active.session().seq());
        assertEquals(0, inbox(staff, "unanswered").get(0).unread());
        chats.send(staff, id, "a1", "Hello");
        assertTrue(inbox(staff, "unanswered").isEmpty());
        assertEquals(0, support.overview(staff).overdue());
        Message next = chats.send(customer, id, "m3", "Another issue");
        assertEquals(next.createdAt(), support.detail(staff, id).item().waitingSince());
    }

    @Test
    void metadataPatchesPreserveOtherFieldsAndNewActivityResumesOnlyOnce() {
        Session s = claim(customer, staff);
        String id = s.id();
        chats.send(customer, id, "m1", "first");
        long until = now() + 60000;
        support.metadata(staff, id, new Metadata("urgent", List.of("跨区", "账户", "账户"), until, null));
        support.metadata(admin, id, new Metadata("high", null, null, null));
        assertTrue(inbox(staff, "mine").isEmpty());
        assertTrue(inbox(staff, "unanswered").isEmpty());
        assertEquals(1, support.overview(staff).snoozed());
        assertEquals(0, support.overview(staff).all());
        assertTrue(inbox(staff, "all").isEmpty());
        assertEquals(0, support.overview(admin).agents().get(0).active());
        assertEquals(
                0,
                routing.staff(admin, "default").stream()
                        .filter(a -> a.id().equals(staff.id()))
                        .findFirst()
                        .orElseThrow()
                        .active());
        var item = support.inbox(staff, "snoozed", "跨区", "high", 0, null, "").get(0);
        assertEquals(List.of("跨区", "账户"), item.labels());
        assertEquals(until, item.snoozedUntil());
        assertEquals(until, chats.thread(staff, id, 0).snoozedUntil());
        assertEquals(until, chats.thread(customer, id, 0).snoozedUntil());
        assertThrows(
                Problem.class,
                () -> support.metadata(staff, id, new Metadata("unknown", null, null, null)));
        assertThrows(
                Problem.class,
                () ->
                        support.metadata(
                                staff, id, new Metadata(null, List.of("one\ntwo"), null, null)));
        assertThrows(
                Problem.class,
                () -> support.metadata(rival, id, new Metadata(null, null, 0L, null)));
        chats.send(customer, id, "m1", "first");
        assertEquals(1, inbox(staff, "snoozed").size());
        chats.send(customer, id, "m2", "wake");
        assertEquals(0, inbox(staff, "mine").get(0).snoozedUntil());
        assertEquals("high", inbox(staff, "mine").get(0).priority());
        support.metadata(staff, id, new Metadata(null, null, 1L, null));
        assertTrue(inbox(staff, "snoozed").isEmpty());
        assertEquals(0, support.detail(staff, id).item().snoozedUntil());
        support.metadata(staff, id, new Metadata(null, null, until, null));
        chats.action(staff, id, "queue", s.version(), null);
        assertEquals(1, inbox(rival, "waiting").size());
    }

    @Test
    void privateNotesDoNotAdvanceCustomerTranscriptOrEnterSearchOrPush() {
        String id = claim(customer, staff).id();
        var before = chats.thread(customer, id, 0);
        var pending = db.queryForList("SELECT id FROM im_work ORDER BY id", String.class);
        String key = id();
        support.note(staff, id, key, "internal");
        support.note(staff, id, key, "internal");
        assertEquals(
                409,
                assertThrows(Problem.class, () -> support.note(staff, id, key, "changed")).code);
        assertThrows(Problem.class, () -> support.note(rival, id, key, "secret"));
        assertThrows(Problem.class, () -> support.note(customer, id, key, "secret"));
        assertEquals(before, chats.thread(customer, id, 0));
        assertEquals(pending, db.queryForList("SELECT id FROM im_work ORDER BY id", String.class));
        assertTrue(support.inbox(admin, "all", "internal", "", 0, null, "").isEmpty());
        assertEquals(1, support.detail(admin, id).notes().size());
        assertEquals("internal", support.detail(staff, id).notes().get(0).body());
        assertThrows(Problem.class, () -> support.detail(customer, id));
        assertThrows(Problem.class, () -> support.detail(rival, id));
        assertThrows(Problem.class, () -> support.detail(stranger, id));
    }

    @Test
    void ratingsBelongToOneClosedSupportSessionAndHistoryFollowsOwner() {
        var s = claim(customer, staff);
        var rating = new Rating(4, "soon", "good");
        assertThrows(Problem.class, () -> support.rate(customer, s.id(), rating));
        chats.action(customer, s.id(), "close", s.version(), null);
        assertNull(support.detail(staff, s.id()).rating());
        assertEquals(new Rating(0, "", ""), support.rating(customer, s.id()));
        assertThrows(Problem.class, () -> support.rate(customer, s.id(), new Rating(6, "yes", "")));
        assertThrows(
                Problem.class, () -> support.rate(customer, s.id(), new Rating(1, "maybe", "")));
        assertThrows(
                Problem.class,
                () -> support.rate(new Actor("one", "u:12", false, false), s.id(), rating));
        assertThrows(
                Problem.class,
                () -> support.rating(new Actor("one", "u:11", false, false, "red"), s.id()));
        support.rate(customer, s.id(), rating);
        support.rate(customer, s.id(), rating);
        assertEquals(
                409,
                assertThrows(
                                Problem.class,
                                () -> support.rate(customer, s.id(), new Rating(1, "no", "bad")))
                        .code);
        support.note(staff, s.id(), "n1", "after close");
        assertEquals(rating, support.detail(staff, s.id()).rating());
        assertEquals(rating, support.rating(customer, s.id()));
        assertEquals(1, support.overview(admin).satisfied());
        assertEquals(1, support.overview(staff).ratings());
        assertEquals(s.id(), inbox(staff, "rated").get(0).session().id());
        assertTrue(inbox(rival, "rated").isEmpty());
        assertEquals(0, support.overview(rival).ratings());
        var next = claim(customer, rival);
        assertTrue(support.detail(rival, next.id()).history().isEmpty());
        assertEquals(s.id(), support.detail(admin, next.id()).history().get(0).id());
        assertEquals(s.id(), inbox(staff, "history").get(0).session().id());
    }

    @Test
    void inboxExcludesDirectChatsAndUnauthorizedBrands() {
        var peer = new Actor("one", "u:42", false, false);
        var dm = chats.accept(peer, chats.invite(customer), "en-US");
        chats.send(customer, dm.id(), "m", "private");
        assertThrows(Problem.class, () -> support.detail(admin, dm.id()));
        assertThrows(Problem.class, () -> support.note(admin, dm.id(), "n", "private"));
        assertThrows(
                Problem.class,
                () -> support.metadata(admin, dm.id(), new Metadata("high", null, null, null)));
        assertThrows(Problem.class, () -> support.rating(customer, dm.id()));
        assertTrue(inbox(admin, "all").isEmpty());
        var branded = new Actor("one", customer.id(), false, false, "premium");
        var s = chats.open(branded, "en-US");
        chats.action(branded, s.id(), "handoff", 0, null);
        assertTrue(inbox(staff, "all").isEmpty());
        assertEquals(0, support.overview(staff).all());
        assertEquals(1, support.overview(admin).all());
        assertEquals(0, support.overview(stranger).all());
        db.update("INSERT INTO im_queue_agent VALUES('one','premium',?)", staff.id());
        assertEquals(1, inbox(staff, "all").size());
        assertEquals(1, support.overview(staff).waiting());
    }

    @Test
    void guestHomeReadsDoNotCreateChatsOrPublishDraftsAndRequireTheGuestToken() throws Exception {
        var mvc =
                MockMvcBuilders.standaloneSetup(
                                new ImController(
                                        chats,
                                        identity,
                                        faq,
                                        support,
                                        routing,
                                        new VisitorIdentity(db, java.util.Optional.empty(), "")))
                        .build();
        var json = new ObjectMapper();
        String token = identity.issue(new MockHttpServletRequest());
        Actor guest = identity.guest(token);
        faq.save(admin, new Faq(null, "zh-CN", "Help", "Public", 0, true));
        faq.save(admin, new Faq(null, "zh-CN", "Draft", "Private", 0, false));
        faq.save(admin, new Faq(null, "zh-CN", "Other brand", "Hidden", 0, true, "vip"));
        faq.save(stranger, new Faq(null, "zh-CN", "Other tenant", "Hidden", 0, true));
        mvc.perform(get("/guest/me")).andExpect(status().isForbidden());
        var home =
                json.readTree(
                                mvc.perform(get("/guest/me").header("X-Im-Guest", token))
                                        .andExpect(status().isOk())
                                        .andReturn()
                                        .getResponse()
                                        .getContentAsByteArray())
                        .path("data");
        assertEquals(guest.id(), home.path("id").asText());
        assertFalse(home.path("online").asBoolean(true));
        assertTrue(chats.list(guest, 0, null).isEmpty());
        var articles =
                json.readTree(
                                mvc.perform(
                                                get("/guest/articles")
                                                        .param("language", "zh-CN")
                                                        .header("X-Im-Guest", token))
                                        .andExpect(status().isOk())
                                        .andReturn()
                                        .getResponse()
                                        .getContentAsByteArray())
                        .path("data");
        assertEquals(1, articles.size());
        assertEquals("Public", articles.get(0).path("answer").asText());
        var session = claim(guest, staff);
        chats.send(staff, session.id(), "a1", "Public reply");
        support.note(staff, session.id(), "n1", "Internal");
        assertEquals("Public reply", support.participant(guest).preview());
        assertEquals(session.id(), support.participant(guest).recent().id());
        assertNull(support.participant(customer).recent());
        chats.action(staff, session.id(), "close", session.version(), "Resolution");
        String path = "/guest/sessions/" + session.id() + "/rating";
        mvc.perform(
                        post(path)
                                .header("X-Im-Guest", token)
                                .contentType("application/json")
                                .content("{\"score\":4.2,\"solved\":\"yes\",\"comment\":\"ok\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(
                        post(path)
                                .header("X-Im-Guest", token)
                                .contentType("application/json")
                                .content("{\"score\":5,\"solved\":\"yes\",\"comment\":\"ok\"}"))
                .andExpect(status().isOk());
        assertEquals(5, support.monitor(staff).ratings().get(0).score());
        assertTrue(support.monitor(rival).ratings().isEmpty());
        assertEquals(
                5,
                json.readTree(
                                mvc.perform(get(path).header("X-Im-Guest", token))
                                        .andExpect(status().isOk())
                                        .andReturn()
                                        .getResponse()
                                        .getContentAsByteArray())
                        .path("data")
                        .path("score")
                        .asInt());
    }

    @Test
    void supervisorCanRouteAnActiveAiConversationOnlyAfterTheCustomerWrites() {
        var session = chats.open(customer, "zh-TW");
        String id = session.id();
        assertThrows(
                Problem.class, () -> chats.action(admin, id, "queue", session.version(), "review"));
        chats.send(customer, id, "message", "儲值");
        assertEquals("deposit", support.detail(admin, id).item().team());
        assertThrows(
                Problem.class, () -> chats.action(staff, id, "queue", session.version(), "review"));
        var queued = chats.action(admin, id, "queue", session.version(), "review");
        assertEquals("WAITING", queued.state());
        assertEquals(
                "review", support.inbox(staff, "all", "", "", 0, null, "review").get(0).team());
        assertEquals(1, support.overview(admin).waiting());
    }

    @Test
    void teamInboxesStayVisibleAndTrackOnlyAccessibleActiveConversations() {
        var names = List.of("deposit", "trading", "general", "review");
        var empty = names.stream().map(name -> new Team(name, 0)).toList();
        assertEquals(empty, support.overview(admin).teams());
        var s = claim(customer, staff);
        assertEquals(names, support.detail(staff, s.id()).teams());
        assertEquals("general", support.detail(staff, s.id()).item().team());
        assertEquals(1, support.inbox(staff, "all", "", "", 0, null, "general").size());
        assertEquals(empty, support.overview(rival).teams());
        assertEquals(empty, support.overview(stranger).teams());
        assertThrows(
                Problem.class, () -> chats.action(staff, s.id(), "queue", s.version(), "unknown"));
        assertThrows(
                Problem.class,
                () -> support.metadata(staff, s.id(), new Metadata(null, null, null, "unknown")));
        var queued = chats.action(staff, s.id(), "queue", s.version(), "trading");
        assertEquals("WAITING", queued.state());
        assertEquals(1, support.inbox(rival, "all", "", "", 0, null, "trading").size());
        assertTrue(support.inbox(staff, "all", "", "", 0, null, "general").isEmpty());
        assertEquals(new Team("trading", 1), support.overview(admin).teams().get(1));
        var owned = chats.action(rival, s.id(), "claim", queued.version(), null);
        assertEquals(empty, support.overview(staff).teams());
        assertEquals("", chats.participantThread(customer, s.id(), 0).team());
        support.metadata(rival, s.id(), new Metadata(null, null, now() + 60000, "review"));
        assertEquals(empty, support.overview(admin).teams());
        chats.send(customer, s.id(), "a", "USDT deposit");
        assertEquals(new Team("review", 1), support.overview(admin).teams().get(3));
        assertEquals(1, support.inbox(rival, "all", "", "", 0, null, "review").size());
        chats.action(rival, s.id(), "close", owned.version(), null);
        assertEquals(empty, support.overview(admin).teams());
        assertEquals(1, support.inbox(admin, "history", "", "", 0, null, "review").size());
    }

    @Test
    void autoAssignmentPrefersGeneralAndKeepsFundRequestsInTheirTeam() {
        routing.assign(admin, new Assignment("default", staff.id(), 1, "资金支持组"));
        routing.assign(admin, new Assignment("default", rival.id(), 2, "general"));
        routing.presence(staff, "online");
        routing.presence(rival, "online");
        routing.save(admin, new Policy("default", "Desk", "Hello", "24/7", true, true, 10));
        var s = chats.open(customer, "zh-CN");
        assertEquals(rival.id(), chats.action(customer, s.id(), "handoff", 0, null).agent());
        var user = new Actor("one", "u:12", false, false);
        var funds = chats.open(user, "zh-CN");
        assertEquals(staff.id(), chats.action(user, funds.id(), "handoff", 0, "deposit").agent());
        assertEquals(1, support.overview(admin).teams().get(0).active());
        assertEquals(1, support.overview(admin).teams().get(2).active());
        assertTrue(support.overview(admin).supervisor());
        assertFalse(support.overview(staff).supervisor());
    }

    @Test
    void namedTeamsRemainScopedAndAppearAlongsideTheDefaultQueues() {
        routing.assign(admin, new Assignment("default", staff.id(), 3, "VIP & 专线"));
        var s = claim(customer, rival);
        var teams = support.detail(rival, s.id()).teams();
        assertEquals(List.of("deposit", "trading", "general", "review", "VIP & 专线"), teams);
        assertFalse(routing.teams("two", "default").contains("VIP & 专线"));
        assertFalse(routing.teams("one", "other").contains("VIP & 专线"));
        chats.action(rival, s.id(), "queue", s.version(), "VIP & 专线");
        assertEquals(new Team("VIP & 专线", 1), support.overview(admin).teams().get(4));
        assertEquals(1, support.inbox(staff, "all", "", "", 0, null, "VIP & 专线").size());
    }

    @Test
    void teamMentionsAndAuditCannotGrantAccessToUnrelatedAgents() {
        Session s = claim(customer, staff);
        support.metadata(staff, s.id(), new Metadata(null, null, null, "deposit"));
        support.note(staff, s.id(), "m1", "@u:23 @u:25 @u:25 内部备注");
        assertEquals(1, support.overview(admin).mentions());
        assertEquals(
                List.of("u:21", "u:25"),
                support.mentions(staff, "default", s.id()).stream().map(Mention::id).toList());
        assertThrows(Problem.class, () -> support.mentions(rival, "default", s.id()));
        assertEquals(0, support.overview(rival).mentions());
        assertEquals(new Team("deposit", 1), support.overview(admin).teams().get(0));
        assertEquals(1, support.inbox(admin, "mentions", "", "", 0, null, "deposit").size());
        assertTrue(support.inbox(admin, "mentions", "", "", 0, null, "general").isEmpty());
        assertTrue(inbox(rival, "mentions").isEmpty());
        assertTrue(support.contacts(rival, "", 0, null).isEmpty());
        assertEquals(1, support.contacts(admin, "River", 0, null).size());
        assertTrue(routing.audit(stranger).isEmpty());
        assertTrue(
                routing.audit(admin).stream()
                        .anyMatch(a -> a.action().equals("NOTE") && a.target().equals(s.id())));
        assertFalse(routing.audit(admin).toString().contains("内部备注"));
        assertThrows(Problem.class, () -> routing.audit(staff));
        assertThrows(Problem.class, () -> routing.settings(staff, "default"));
        assertThrows(
                Problem.class,
                () -> routing.save(staff, new Policy("default", "", "", "", true, true, 12)));
        assertThrows(Problem.class, () -> routing.presence(customer, "online"));
        routing.presence(staff, "busy");
        assertEquals("busy", routing.status(staff));
        db.update("UPDATE im_presence SET seen_at=1");
        assertEquals("offline", routing.status(staff));
    }

    @Test
    void offlineStaffMustExplicitlyGoOnlineToClaimAndStaleRequestsCannotChangePresence() {
        var id = chats.open(customer, "zh-CN").id();
        var queued = chats.action(customer, id, "handoff", 0, null);
        routing.presence(staff, "online");
        db.update("UPDATE im_presence SET seen_at=1");
        var offline =
                assertThrows(
                        Problem.class,
                        () -> chats.action(staff, id, "claim", queued.version(), null));
        assertEquals(409, offline.code);
        assertEquals("AGENT_OFFLINE", offline.getMessage());
        assertEquals("offline", routing.status(staff));

        var taken =
                tx.execute(
                        status -> chats.action(staff, id, "claimOnline", queued.version(), null));
        assertEquals("online", routing.status(staff));
        assertEquals("HUMAN", taken.state());
        assertEquals(staff.id(), taken.agent());
        assertEquals("CLAIMED", taken.reason());
        assertEquals(queued.version() + 1, taken.version());
        assertEquals(
                2,
                db.queryForObject(
                        "SELECT COUNT(*) FROM im_audit WHERE action='PRESENCE' AND target='online'",
                        Integer.class));
        routing.presence(rival, "offline");
        var lost =
                assertThrows(
                        Problem.class,
                        () ->
                                tx.execute(
                                        status ->
                                                chats.action(
                                                        rival,
                                                        id,
                                                        "claimOnline",
                                                        queued.version(),
                                                        null)));
        assertEquals("STATE_CHANGED", lost.getMessage());
        assertEquals("offline", routing.status(rival));
        assertEquals(staff.id(), chats.load(staff.tenant(), id, false).agent());
    }

    @Test
    void goingOnlineRespectsBusyAwayCapacityAndSupervisorPermissions() {
        var first = claim(customer, staff);
        routing.assign(admin, new Assignment("default", staff.id(), 1, "general"));
        var another = new Actor("one", "u:12", false, false);
        String id = chats.open(another, "zh-CN").id();
        chats.action(another, id, "handoff", 0, null);
        routing.presence(staff, "offline");
        var full =
                assertThrows(
                        Problem.class,
                        () ->
                                tx.execute(
                                        status -> chats.action(staff, id, "claimOnline", 1, null)));
        assertEquals("AGENT_AT_CAPACITY", full.getMessage());
        assertEquals("offline", routing.status(staff));
        assertEquals("WAITING", chats.load("one", id, false).state());
        for (String value : List.of("busy", "away")) {
            routing.presence(rival, value);
            var unavailable =
                    assertThrows(
                            Problem.class,
                            () ->
                                    tx.execute(
                                            status ->
                                                    chats.action(
                                                            rival, id, "claimOnline", 1, null)));
            assertEquals(
                    "AGENT_" + value.toUpperCase(java.util.Locale.ROOT), unavailable.getMessage());
            assertEquals(value, routing.status(rival));
        }
        assertThrows(Problem.class, () -> chats.action(another, id, "claimOnline", 1, null));
        assertThrows(Problem.class, () -> chats.action(stranger, id, "claimOnline", 1, null));
        assertThrows(
                Problem.class,
                () -> chats.action(rival, first.id(), "takeoverOnline", first.version(), null));
        assertEquals("away", routing.status(rival));
        var taken =
                tx.execute(
                        status ->
                                chats.action(
                                        admin,
                                        first.id(),
                                        "takeoverOnline",
                                        first.version(),
                                        null));
        assertEquals(admin.id(), taken.agent());
        assertEquals("online", routing.status(admin));
    }

    @Test
    void staleClaimAndTakeoverCannotClearAnotherSeatsSnooze() {
        String id = chats.open(customer, "zh-CN").id();
        var queued = chats.action(customer, id, "handoff", 0, null);
        long until = now() + 60000;
        support.metadata(admin, id, new Metadata(null, null, until, null));
        for (String action : List.of("claim", "claimOnline")) {
            var failure =
                    assertThrows(
                            Problem.class,
                            () ->
                                    tx.execute(
                                            status ->
                                                    chats.action(
                                                            staff,
                                                            id,
                                                            action,
                                                            queued.version(),
                                                            null)));
            assertEquals("SESSION_SNOOZED", failure.getMessage());
        }
        assertEquals("offline", routing.status(staff));
        assertEquals(until, chats.thread(admin, id, 0).snoozedUntil());
        support.metadata(admin, id, new Metadata(null, null, 0L, null));
        var claimed =
                tx.execute(
                        status -> chats.action(staff, id, "claimOnline", queued.version(), null));
        support.metadata(staff, id, new Metadata(null, null, until, null));
        for (String action : List.of("takeover", "takeoverOnline")) {
            var failure =
                    assertThrows(
                            Problem.class,
                            () ->
                                    tx.execute(
                                            status ->
                                                    chats.action(
                                                            admin,
                                                            id,
                                                            action,
                                                            claimed.version(),
                                                            null)));
            assertEquals("SESSION_SNOOZED", failure.getMessage());
        }
        assertEquals("offline", routing.status(admin));
        assertEquals(until, chats.thread(admin, id, 0).snoozedUntil());
        assertEquals(staff.id(), chats.load("one", id, false).agent());
    }

    @Test
    void reopeningArchivesFeedbackAndStartsANewReviewWithUniqueActiveKey() {
        var s = chats.open(customer, "en-US");
        assertThrows(Problem.class, () -> chats.action(admin, s.id(), "takeover", 0, null));
        chats.action(customer, s.id(), "handoff", 0, "deposit");
        assertEquals("deposit", support.detail(admin, s.id()).item().team());
        chats.action(staff, s.id(), "claim", 1, null);
        assertThrows(Problem.class, () -> chats.action(rival, s.id(), "takeover", 2, null));
        var taken = chats.action(admin, s.id(), "takeover", 2, null);
        assertEquals(admin.id(), taken.agent());
        assertThrows(Problem.class, () -> chats.send(staff, s.id(), "no", "old owner"));
        var closed = chats.action(admin, s.id(), "close", taken.version(), "Resolved internally");
        assertEquals("Resolved internally", support.detail(admin, s.id()).resolution());
        assertFalse(chats.thread(customer, s.id(), 0).toString().contains("Resolved internally"));
        routing.save(admin, new Policy("default", "Desk", "Hello", "Mon", false, false, 2));
        var rating = new Rating(4, "yes", "ok");
        assertThrows(Problem.class, () -> support.rate(customer, s.id(), rating));
        routing.save(admin, new Policy("default", "Desk", "Hello", "Mon", false, true, 2));
        support.rate(customer, s.id(), rating);
        assertThrows(
                Problem.class,
                () -> chats.action(customer, s.id(), "reopen", closed.version(), null));
        var again = chats.action(admin, s.id(), "reopen", closed.version(), null);
        assertEquals(1, inbox(staff, "waiting").size());
        var claimed = chats.action(staff, s.id(), "claim", again.version(), null);
        var second = chats.action(staff, s.id(), "close", claimed.version(), null);
        assertEquals(0, support.rating(customer, s.id()).score());
        assertEquals("", support.detail(admin, s.id()).resolution());
        assertEquals(0, inbox(admin, "rated").size());
        var fresh = new Rating(5, "yes", "new review");
        assertEquals(rating, support.detail(admin, s.id()).previousResolutions().get(0).rating());
        assertEquals(
                "Resolved internally",
                support.detail(admin, s.id()).previousResolutions().get(0).resolution());
        assertThrows(Problem.class, () -> support.rate(customer, s.id(), fresh, closed.version()));
        support.rate(customer, s.id(), fresh, second.version());
        assertEquals(fresh, support.rating(customer, s.id()));
        assertEquals(1, inbox(admin, "rated").size());
        var next = chats.open(customer, "en-US");
        assertEquals(
                409,
                assertThrows(
                                Problem.class,
                                () -> chats.action(staff, s.id(), "reopen", second.version(), null))
                        .code);
        assertEquals(next.id(), chats.open(customer, "en-US").id());
    }

    @Test
    void tiedTimestampsPaginateInboxAndContactsWithoutDuplicates() {
        for (int i = 100; i < 152; i++) {
            Actor owner = new Actor("one", "u:" + i, false, false);
            chats.open(owner, "en-US");
        }
        db.update("UPDATE im_session SET updated_at=123");
        var page = inbox(admin, "all");
        assertEquals(50, page.size());
        Session last = page.get(49).session();
        var remaining = support.inbox(admin, "all", "", "", last.updatedAt(), last.id(), "");
        assertEquals(2, remaining.size());
        assertTrue(java.util.Collections.disjoint(page, remaining));
        assertEquals(2, support.contacts(admin, "", last.updatedAt(), last.id()).size());
    }

    @Test
    void concurrentIdenticalNotesAndConflictingRatingsProduceOneResult() throws Exception {
        Session s = claim(customer, staff);
        var closed = chats.action(staff, s.id(), "close", s.version(), null);
        var pool = Executors.newFixedThreadPool(4);
        try {
            var gate = new CyclicBarrier(4);
            java.util.ArrayList<Future<Integer>> results = new java.util.ArrayList<>();
            for (int i = 1; i <= 4; i++) {
                int score = i;
                results.add(
                        pool.submit(
                                () -> {
                                    gate.await(5, TimeUnit.SECONDS);
                                    tx.executeWithoutResult(
                                            status ->
                                                    support.note(
                                                            staff, closed.id(), "dup", "private"));
                                    try {
                                        tx.executeWithoutResult(
                                                status ->
                                                        support.rate(
                                                                customer,
                                                                closed.id(),
                                                                new Rating(score, "soon", "")));
                                        return 1;
                                    } catch (Problem conflict) {
                                        assertEquals(409, conflict.code);
                                        return 0;
                                    }
                                }));
            }
            int accepted = 0;
            for (var result : results) accepted += result.get(10, TimeUnit.SECONDS);
            assertEquals(1, accepted);
            assertEquals(1, support.detail(staff, s.id()).notes().size());
            assertEquals(1, support.overview(staff).ratings());
            assertEquals(s.id(), inbox(staff, "rated").get(0).session().id());
            assertTrue(inbox(rival, "rated").isEmpty());
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void assistantOnlySeesPublicTextAndNeverSendsADraft() {
        var s = claim(customer, staff);
        chats.send(customer, s.id(), "ask", "Where do I find invoices?");
        support.note(staff, s.id(), "secret", "Internal-only case details");
        db.update(
                "INSERT INTO im_faq(id,tenant,brand,language,question,answer,published)"
                        + " VALUES(?,?,?,?,?,?,TRUE)",
                id(),
                "one",
                "default",
                "en-US",
                "Where do I find invoices?",
                "See documents.");
        assertThrows(Problem.class, () -> support.assistSession(rival, s.id()));
        var current = support.assistSession(staff, s.id());
        var draft = faq.assist("one", current);
        assertEquals("faq", draft.source());
        assertEquals("See documents.", draft.reply());
        assertFalse(draft.summary().contains("Internal"));
        assertEquals(current.seq(), chats.thread(customer, s.id(), 0).session().seq());
    }

    @Test
    void visitIdentityDoesNotGrantAccessOrMergeConversations() {
        var visitors = new VisitorIdentity(db, java.util.Optional.empty(), "10.0.0.0/8,::1/128");
        var request = new MockHttpServletRequest();
        request.setRemoteAddr("10.1.2.3");
        request.addHeader("X-Forwarded-For", "203.0.113.42, 198.51.100.8, 10.2.2.2");
        request.addHeader("User-Agent", "Mozilla/5.0 (iPhone) Mobile Safari/500");
        assertEquals("198.51.100.8", visitors.ip(request));
        request.setRemoteAddr("192.0.2.9");
        assertEquals("192.0.2.9", visitors.ip(request));
        var hints =
                new VisitorIdentity.Hints(
                        "abcdef1234567890abcdef1234567890", "Asia/Singapore", "400x800", "zh-CN");
        Actor guest = new Actor("one", "g:" + id(), false, false);
        Actor another = new Actor("one", "g:" + id(), false, false);
        Session first = claim(guest, staff);
        Session second = claim(another, rival);
        visitors.recordVisit(first, guest, hints, request, "");
        visitors.recordVisit(second, another, hints, request, "");
        var source = VisitorIdentity.origin(db, staff, first);
        assertEquals("iOS", source.os());
        assertEquals("Safari", source.browser());
        assertEquals(2, source.visits());
        assertNull(VisitorIdentity.origin(db, rival, first));
        assertThrows(Problem.class, () -> chats.thread(another, first.id(), 0));
        assertEquals(1, support.inbox(staff, "all", source.identifier(), "", 0, null, "").size());
        assertTrue(
                support.contacts(staff, source.ip(), 0, null).get(0).name().contains(source.ip()));
        assertEquals(2, support.contacts(admin, source.ip(), 0, null).size());
        assertTrue(support.contacts(stranger, source.ip(), 0, null).isEmpty());
        var newBrand = new Actor("one", "g:" + id(), false, false, "otherBrand");
        var third = chats.open(newBrand, "en-US");
        visitors.recordVisit(third, newBrand, hints, request, "");
        assertNotEquals(source.identifier(), VisitorIdentity.origin(db, admin, third).identifier());
    }

    @Test
    void usernameThenContactDetailsAreUsedInAllDeskViews() {
        Session s = claim(customer, staff);
        db.update(
                "UPDATE blade_user SET"
                    + " name='',account='rivers',email='river@example.invalid',phone='123456789'"
                    + " WHERE id=11");
        assertEquals("rivers", support.detail(staff, s.id()).item().customerName());
        db.update("UPDATE blade_user SET account=NULL WHERE id=11");
        assertEquals(
                "r***@example.invalid",
                support.contacts(staff, "river@example.invalid", 0, null).get(0).name());
        db.update("UPDATE blade_user SET email=NULL WHERE id=11");
        assertEquals("***6789", inbox(staff, "mine").get(0).customerName());
        chats.action(staff, s.id(), "close", s.version(), null);
        support.rate(customer, s.id(), new Rating(4, "yes", ""));
        assertEquals("***6789", support.monitor(admin).ratings().get(0).customerName());
    }

    @Test
    void readsGeoRegionFromBundledDatabaseWithoutNetwork() throws Exception {
        var geo =
                new net.dreamlu.mica.ip2region.impl.Ip2regionSearcherImpl(
                        new org.springframework.core.io.DefaultResourceLoader(),
                        new net.dreamlu.mica.ip2region.config.Ip2regionProperties());
        geo.afterPropertiesSet();
        try {
            var visitors = new VisitorIdentity(db, java.util.Optional.of(geo), "");
            var req = new MockHttpServletRequest();
            req.setRemoteAddr("8.8.8.8");
            var s = claim(customer, staff);
            visitors.recordVisit(s, customer, null, req, "");
            assertFalse(VisitorIdentity.origin(db, staff, s).region().isBlank());
        } finally {
            geo.destroy();
        }
    }

    @Test
    void disabledBrandStartsHumanSupportOnlyWhenCustomerStartsConversation() {
        chats.configure(admin, "default", false);
        assertNull(support.participant(customer).recent());
        Session s = chats.open(customer, "zh-CN");
        assertEquals("WAITING", s.state());
        assertEquals(s, chats.open(customer, "zh-CN"));
        assertEquals(1, inbox(staff, "waiting").size());
        assertEquals(
                "AI", chats.open(new Actor("one", "u:11", false, false, "north"), "en-US").state());
    }

    @Test
    void disabledBrandRoutesExistingChatOnNextMessage() {
        Session s = chats.open(customer, "en-US");
        chats.configure(admin, "default", false);
        chats.send(customer, s.id(), "m1", "hello");
        assertEquals("WAITING", chats.thread(customer, s.id(), 0).session().state());
    }

    @Test
    void aiDoesNotTriggerSlaAndSupervisorCanTakeOver() {
        Session s = chats.open(customer, "en-US");
        chats.send(customer, s.id(), "m1", "Need help");
        db.update("UPDATE im_message SET created_at=1 WHERE session_id=?", s.id());
        assertEquals(0, support.overview(admin).unanswered());
        assertTrue(support.monitor(admin).alerts().isEmpty());
        assertThrows(Problem.class, () -> chats.action(staff, s.id(), "takeover", 0, null));
        Session owned = chats.action(admin, s.id(), "takeover", 0, null);
        assertEquals(admin.id(), owned.agent());
        assertEquals(1, inbox(admin, "overdue").size());
    }

    @Test
    void reopenStartsFreshWaitingPeriod() {
        Session s = claim(customer, staff);
        Session closed = chats.action(staff, s.id(), "close", s.version(), null);
        db.update("UPDATE im_message SET created_at=1 WHERE session_id=?", s.id());
        var reopened = chats.action(staff, s.id(), "reopen", closed.version(), null);
        assertEquals(reopened.updatedAt(), support.detail(staff, s.id()).item().waitingSince());
        assertTrue(support.monitor(staff).alerts().isEmpty());
    }

    @Test
    void snoozePreventsStaffReplyUntilResumed() {
        Session s = claim(customer, staff);
        support.metadata(staff, s.id(), new Metadata(null, null, now() + 60000, null));
        assertEquals(
                409,
                assertThrows(Problem.class, () -> chats.send(staff, s.id(), "a", "reply")).code);
        support.metadata(staff, s.id(), new Metadata(null, null, 0L, null));
        assertEquals("reply", chats.send(staff, s.id(), "a", "reply").body());
    }

    @Test
    void depositTextMarksTeamWithoutSharingOrderOrDemandingAgent() {
        Session s = chats.open(customer, "en-US");
        chats.send(customer, s.id(), "a", "USDT deposit");
        chats.send(customer, s.id(), "b", "入金");
        var item = support.detail(admin, s.id()).item();
        assertEquals("AI", item.session().state());
        assertEquals("deposit", item.team());
        assertEquals(List.of("入金未到账"), item.labels());
        assertTrue(
                chats.thread(customer, s.id(), 0).messages().stream()
                        .allMatch(m -> m.kind().equals("USER")));
    }

    @Test
    void customersNeverSeeOperatorLoginNamesOrDepartments() {
        db.update("UPDATE blade_user SET name='管理员' WHERE tenant_id='one' AND id=25");
        var s = claim(customer, admin);
        support.metadata(admin, s.id(), new Metadata(null, null, null, "trading"));
        chats.send(admin, s.id(), "r1", "I can help");
        var view = chats.participantThread(customer, s.id(), 0);
        assertEquals("", view.agentName());
        assertEquals("", view.team());
        assertEquals("", view.messages().get(view.messages().size() - 1).authorName());
        assertFalse(view.toString().contains("管理员"));
        assertEquals("管理员", support.detail(admin, s.id()).item().agentName());
        assertEquals("trading", support.detail(admin, s.id()).item().team());
        var publicProfile = new Assignment("default", admin.id(), 5, "general", " 小悦 ");
        assertThrows(Problem.class, () -> routing.assign(staff, publicProfile));
        for (var invalid :
                List.of(
                        "管理员",
                        "管理員",
                        "主管坐席",
                        "Administrator",
                        "Admin.",
                        "Ａｄｍｉｎ",
                        "123456",
                        "u:25",
                        "test@example.invalid",
                        "a".repeat(33))) {
            assertThrows(
                    Problem.class,
                    () ->
                            routing.assign(
                                    admin,
                                    new Assignment("default", admin.id(), 5, "general", invalid)));
        }
        db.update(
                "INSERT INTO im_staff_alias"
                    + " VALUES('two','default',?,'Another'),('one','vip',?,'Other')",
                admin.id(),
                admin.id());
        assertEquals("", chats.participantThread(customer, s.id(), 0).agentName());
        routing.assign(admin, publicProfile);
        routing.assign(admin, new Assignment("default", admin.id(), 6, "general"));
        assertEquals(
                "小悦",
                routing.staff(admin, "default").stream()
                        .filter(row -> row.id().equals(admin.id()))
                        .findFirst()
                        .orElseThrow()
                        .publicName());
        var named = chats.participantThread(customer, s.id(), 0);
        assertEquals("小悦", named.agentName());
        assertEquals("小悦", named.messages().get(named.messages().size() - 1).authorName());
        assertFalse(named.toString().contains("管理员"));
        assertEquals(
                "管理员",
                chats.thread(admin, s.id(), 0)
                        .messages()
                        .get(named.messages().size() - 1)
                        .authorName());
        routing.assign(admin, new Assignment("default", admin.id(), 6, "general", ""));
        assertEquals("", chats.participantThread(customer, s.id(), 0).agentName());
    }

    @Test
    void historyOnlyReturnsPublicPreviewAndSupportsReassignedAuthors() throws Exception {
        Session s = claim(customer, staff);
        chats.send(customer, s.id(), "q", "How to verify my account?");
        chats.send(staff, s.id(), "a", "First agent reply");
        support.note(staff, s.id(), "internal", "team only");
        var summary = chats.list(customer, 0, null).get(0);
        var json = new ObjectMapper().valueToTree(summary);
        assertEquals(s.id(), json.get("id").asText());
        assertEquals("How to verify my account?", json.get("subject").asText());
        assertEquals("First agent reply", json.get("preview").asText());
        assertEquals(1, summary.unread());
        assertEquals(1, support.participant(customer).unread());
        var view = chats.thread(customer, s.id(), 0);
        var message = view.messages().get(view.messages().size() - 1);
        assertEquals("", message.authorName());
        chats.read(customer, s.id(), message.seq());
        assertEquals(0, chats.list(customer, 0, null).get(0).unread());
    }

    @Test
    void offlineAssistantOffersOrderSelectionAndDraftWithoutInventingAnOrderState()
            throws Exception {
        Session s = chats.open(customer, "zh-CN");
        String question = "我的入金还没到账，订单 123456789";
        var answer = faq.answer(customer.tenant(), s, 1, question);
        assertTrue(answer.text().contains("选择"));
        assertFalse(answer.text().contains("123456789"));
        var guest = new Actor("one", "g:" + id(), false, false);
        assertTrue(
                faq.answer("one", chats.open(guest, "zh-CN"), 1, question).text().contains("登录"));
        chats.send(customer, s.id(), "q1", question);
        var current = chats.thread(customer, s.id(), 0).session();
        var hint = faq.assist(customer.tenant(), current);
        assertEquals("template", hint.source());
        assertFalse(hint.reply().isBlank());
        assertFalse(hint.summary().contains("123456789"));
        assertEquals(current.seq(), chats.thread(customer, s.id(), 0).session().seq());
    }

    @Test
    void explicitRequestsInContextAreRecognizedButQuestionsAndNegationAreNot() {
        assertTrue(ConversationService.requestsHuman("是的，麻烦转人工客服。"));
        assertTrue(ConversationService.requestsHuman("入金没有到账，请帮我转人工。"));
        assertTrue(ConversationService.requestsHuman("I need help, please connect me to a human."));
        assertFalse(ConversationService.requestsHuman("先不用转人工"));
        assertFalse(ConversationService.requestsHuman("请问怎么转人工？"));
        assertFalse(ConversationService.requestsHuman("不需要，转人工这个按钮在哪里？"));
    }
}
