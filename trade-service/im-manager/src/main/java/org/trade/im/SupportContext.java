package org.trade.im;

import static org.trade.im.ImTypes.*;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Set;

@Service
@Transactional(readOnly = true)
class SupportContext {
    record Deposit(
            String id,
            String orderNo,
            String amount,
            String currency,
            String status,
            long createdAt) {}

    record Profile(
            String country,
            String email,
            String phone,
            String kyc,
            List<String> accounts,
            List<Deposit> orders,
            VisitorIdentity.Origin origin) {}

    private record Customer(
            long id, String country, String email, String phone, String kyc, String groupId) {}

    private static final String DEPOSITS =
            """
            SELECT d.id,d.order_no,d.base_order_amount,d.base_currency,d.status,d.create_time
            FROM payment_deposit_order d JOIN blade_user u ON u.id=d.user_id AND u.is_deleted=0
            """;
    private static final String LINKED =
            DEPOSITS
                    + """
                      JOIN im_session_deposit link ON link.deposit_id=d.id
                      WHERE u.tenant_id=? AND d.user_id=? AND d.is_deleted=0 AND link.session_id=?
                      """;
    private static final RowMapper<Deposit> DEPOSIT =
            (rs, i) -> {
                var amount = rs.getBigDecimal("base_order_amount");
                var at = rs.getTimestamp("create_time");
                return new Deposit(
                        rs.getString("id"),
                        masked(rs.getString("order_no")),
                        amount == null ? "" : amount.stripTrailingZeros().toPlainString(),
                        rs.getString("base_currency"),
                        rs.getString("status"),
                        at == null ? 0 : at.getTime());
            };

    private final JdbcTemplate db;
    private final ConversationService chats;
    private final ImIdentity identity;

    SupportContext(JdbcTemplate db, ConversationService chats, ImIdentity identity) {
        this.db = db;
        this.chats = chats;
        this.identity = identity;
    }

    private static String masked(String value) {
        return value == null || value.length() <= 4
                ? "••••"
                : "•••• " + value.substring(value.length() - 4);
    }

    private static String email(String value) {
        if (value == null || value.isBlank()) return "";
        int at = value.indexOf('@');
        if (at < 1 || at != value.lastIndexOf('@')) return "****";
        String local =
                at < 3 ? "**" : value.substring(0, 1) + "*".repeat(at - 2) + value.charAt(at - 1);
        return local + value.substring(at);
    }

    private static String phone(String value) {
        if (value == null || value.isBlank()) return "";
        if (value.length() < 7) return "****";
        return value.substring(0, 3)
                + "*".repeat(Math.max(1, value.length() - 7))
                + value.substring(value.length() - 4);
    }

    private Session session(Actor actor, String id, boolean write) {
        Session s = chats.load(actor.tenant(), id, write);
        chats.checkRead(actor, s);
        require("SUPPORT".equals(s.kind()), 403, "SUPPORT_ONLY");
        return s;
    }

    private Customer customer(Actor actor, Session s) {
        if (!s.customer().matches("u:[1-9][0-9]{0,18}")) return null;
        return db
                .query(
                        """
                        SELECT c.id,c.country,u.email,u.phone,c.is_kyc_auth,c.client_group_id
                        FROM crm_client c JOIN blade_user u ON u.id=c.id
                        WHERE u.tenant_id=? AND u.id=? AND u.is_deleted=0
                        """,
                        (rs, i) -> {
                            return new Customer(
                                    rs.getLong("id"),
                                    rs.getString("country"),
                                    rs.getString("email"),
                                    rs.getString("phone"),
                                    rs.getBoolean("is_kyc_auth") ? "verified" : "unverified",
                                    rs.getString("client_group_id"));
                        },
                        actor.tenant(),
                        new java.math.BigInteger(s.customer().substring(2)))
                .stream()
                .findFirst()
                .orElse(null);
    }

    private static final String GRANT_QUERY =
            """
            SELECT DISTINCT m.code FROM blade_user u
            JOIN blade_role r ON r.tenant_id=u.tenant_id AND r.is_deleted=0
             AND FIND_IN_SET(r.id,u.role_id)>0 AND FIND_IN_SET(r.id,:selectedRoles)>0
            JOIN blade_role_menu rm ON rm.role_id=r.id
            JOIN blade_menu m ON m.id=rm.menu_id AND m.is_deleted=0
            WHERE u.tenant_id=:tenant AND u.id=:operator AND u.status=1 AND u.is_deleted=0
             AND r.role_alias NOT IN ('agent','client')
             AND (:supervisor OR EXISTS(SELECT 1 FROM crm_manager mgr WHERE mgr.id=u.id
               AND FIND_IN_SET(%s,mgr.client_group)>0))
            """;

    static final String ORDER_MATCH =
            """
OR ((x.agent=:staff OR :supervisor) AND EXISTS(
  SELECT 1 FROM im_session_deposit link JOIN payment_deposit_order o ON o.id=link.deposit_id
  JOIN crm_client customer ON customer.id=o.user_id
  WHERE link.session_id=x.id AND o.is_deleted=0 AND o.order_no=:keyword
    AND o.user_id=cu.id AND EXISTS (
"""
                    + GRANT_QUERY.formatted("customer.client_group_id")
                    + " AND m.code='payment:deposit-order')))";

    private Set<String> grants(Actor actor, Session s, Customer customer) {
        if ((!actor.supervisor() && !actor.id().equals(s.agent()))
                || actor.roles() == null
                || actor.roles().isBlank()) return Set.of();
        return Set.copyOf(
                new org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate(db)
                        .queryForList(
                                GRANT_QUERY.formatted(":groupId")
                                        + """
AND (m.code='payment:deposit-order' OR EXISTS(
  SELECT 1 FROM blade_role_scope rs JOIN blade_scope_api scope ON scope.id=rs.scope_id
  WHERE rs.role_id=r.id AND rs.scope_category=2 AND COALESCE(scope.is_deleted,0)=0
  AND ((m.code='customer:list' AND scope.resource_code='crm:client:detail')
    OR (m.code='customer:account' AND scope.resource_code='core:account:list'))))
""",
                                java.util.Map.of(
                                        "tenant",
                                        actor.tenant(),
                                        "operator",
                                        Long.parseLong(actor.id().substring(2)),
                                        "supervisor",
                                        actor.supervisor(),
                                        "selectedRoles",
                                        actor.roles(),
                                        "groupId",
                                        customer.groupId()),
                                String.class));
    }

    public Profile profile(Actor actor, String id) {
        require(actor.staff(), 403, "DESK_FORBIDDEN");
        Session s = session(actor, id, false);
        Customer customer = customer(actor, s);
        var origin = VisitorIdentity.origin(db, actor, s);
        if (customer == null) return new Profile("", "", "", "", List.of(), List.of(), origin);
        var permissions = grants(actor, s, customer);
        boolean show = permissions.contains("customer:list");
        List<String> accounts =
                permissions.contains("customer:account")
                        ? db.query(
                                "SELECT id FROM trade_account WHERE client_id=? AND is_deleted=0"
                                        + " ORDER BY id DESC LIMIT 5",
                                (rs, i) -> masked(rs.getString("id")),
                                customer.id())
                        : List.of();
        List<Deposit> orders =
                permissions.contains("payment:deposit-order")
                        ? db.query(
                                LINKED + " ORDER BY link.seq DESC LIMIT 10",
                                DEPOSIT,
                                actor.tenant(),
                                customer.id(),
                                id)
                        : List.of();
        return new Profile(
                show ? customer.country() : "",
                show ? email(customer.email()) : "",
                show ? phone(customer.phone()) : "",
                show ? customer.kyc() : "",
                accounts,
                orders,
                origin);
    }

    public List<Deposit> choices(Actor actor, String id) {
        require(!actor.staff(), 403, "CUSTOMER_REQUIRED");
        Session s = session(actor, id, false);
        Customer customer = customer(actor, s);
        require(customer != null, 403, "CUSTOMER_REQUIRED");
        return db.query(
                DEPOSITS
                        + """
                          WHERE u.tenant_id=? AND d.user_id=? AND d.is_deleted=0
                          ORDER BY d.create_time DESC,d.id DESC LIMIT 20
                          """,
                DEPOSIT,
                actor.tenant(),
                customer.id());
    }

    public Deposit card(Actor actor, String id, long seq) {
        Session s = session(actor, id, false);
        Customer customer = customer(actor, s);
        require(
                customer != null
                        && (!actor.staff()
                                || grants(actor, s, customer).contains("payment:deposit-order")),
                403,
                "ORDER_FORBIDDEN");
        return db
                .query(LINKED + " AND link.seq=?", DEPOSIT, actor.tenant(), customer.id(), id, seq)
                .stream()
                .findFirst()
                .orElseThrow(() -> new Problem(404, "ORDER_NOT_FOUND"));
    }

    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public Message share(Actor actor, String id, String depositId, String clientId) {
        require(!actor.staff(), 403, "CUSTOMER_REQUIRED");
        require(
                clientId != null
                        && clientId.matches("[a-zA-Z0-9_-]{1,64}")
                        && depositId != null
                        && depositId.matches("[1-9][0-9]{0,18}"),
                400,
                "INVALID_INPUT");
        Session s = session(actor, id, true);
        Customer owner = customer(actor, s);
        require(owner != null, 403, "CUSTOMER_REQUIRED");
        var prior =
                db.query(
                        """
                        SELECT m.seq,m.body,m.created_at,l.deposit_id FROM im_message m
                        LEFT JOIN im_session_deposit l ON l.session_id=m.session_id AND l.seq=m.seq
                        WHERE m.session_id=? AND m.author=? AND m.client_id=?
                        """,
                        (rs, i) -> {
                            require(
                                    depositId.equals(rs.getString("deposit_id")),
                                    409,
                                    "ID_ALREADY_USED");
                            return new Message(
                                    rs.getLong("seq"),
                                    actor.id(),
                                    "DEPOSIT",
                                    rs.getString("body"),
                                    rs.getLong("created_at"));
                        },
                        id,
                        actor.id(),
                        clientId);
        if (!prior.isEmpty()) return prior.get(0);
        require(!s.state().equals("CLOSED"), 409, "SESSION_CLOSED");
        Deposit d =
                db
                        .query(
                                DEPOSITS
                                        + " WHERE u.tenant_id=? AND d.user_id=? AND d.id=? AND"
                                        + " d.is_deleted=0",
                                DEPOSIT,
                                actor.tenant(),
                                owner.id(),
                                new java.math.BigInteger(depositId))
                        .stream()
                        .findFirst()
                        .orElseThrow(() -> new Problem(404, "ORDER_NOT_FOUND"));
        identity.limit("send:" + actor.tenant() + ":" + actor.id(), 60);
        chats.resumeSnoozed(s);
        Message m = chats.append(s, actor.id(), "DEPOSIT", clientId, d.orderNo());
        db.update(
                "INSERT INTO im_session_deposit(session_id,seq,deposit_id) VALUES(?,?,?)",
                id,
                m.seq(),
                Long.parseLong(d.id()));
        if ("AI".equals(s.state())) chats.action(actor, id, "handoff", s.version(), "deposit");
        return m;
    }
}
