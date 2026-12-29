package org.springblade.system.controller;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.MybatisSqlSessionFactoryBuilder;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Validation;
import org.apache.ibatis.mapping.Environment;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.mybatis.spring.SqlSessionTemplate;
import org.mybatis.spring.transaction.SpringManagedTransactionFactory;
import org.springblade.core.cache.utils.CacheUtil;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.BladeUser;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.system.entity.Role;
import org.springblade.system.mapper.RoleMapper;
import org.springblade.system.service.IRoleMenuService;
import org.springblade.system.service.IRoleScopeService;
import org.springblade.system.service.IRoleService;
import org.springblade.system.service.impl.RoleServiceImpl;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.HashMap;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class RoleRemarkTest {
    @Test
    void bothSaveEndpointsValidateTheRemark() throws Exception {
        var controller = new RoleController(mock(IRoleService.class));
        var submit = RoleController.class.getMethod("submit", Role.class);
        var withGrants = RoleController.class.getMethod("submitWithGrants", RoleController.RoleUpdate.class);
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            var validator = factory.getValidator().forExecutables();
            for (int length : new int[]{0, 255, 256}) {
                Role role = new Role();
                role.setRemark("说".repeat(length));
                var update = new RoleController.RoleUpdate(role, List.of(), List.of(), List.of());
                assertEquals(length <= 255, validator.validateParameters(controller, submit, new Object[]{role}).isEmpty());
                assertEquals(length <= 255, validator.validateParameters(controller, withGrants, new Object[]{update}).isEmpty());
            }
        }
    }

    @Test
    @EnabledIfEnvironmentVariable(named = "LEX_SQL_TEST_URL", matches = ".+")
    void onlyRoleManagementCanReadRemarksAndFailedGrantsRollBack() {
        var db = new DriverManagerDataSource(System.getenv("LEX_SQL_TEST_URL"), "root", System.getenv("LEX_SQL_TEST_PASSWORD"));
        var config = new MybatisConfiguration(new Environment("test", new SpringManagedTransactionFactory(), db));
        config.addMapper(RoleMapper.class);
        var sql = new SqlSessionTemplate(new MybatisSqlSessionFactoryBuilder().build(config));
        var roles = new RoleServiceImpl(mock(IRoleMenuService.class), mock(IRoleScopeService.class)) {
            { baseMapper = sql.getMapper(RoleMapper.class); }
        };
        var transactions = new DataSourceTransactionManager(db);
        var proxy = new ProxyFactory(new RoleController(roles));
        proxy.addAdvice(new TransactionInterceptor(transactions, new AnnotationTransactionAttributeSource()));
        var controller = (RoleController) proxy.getProxy();
        try (var auth = mockStatic(AuthUtil.class); var cache = mockStatic(CacheUtil.class)) {
            auth.when(AuthUtil::getTenantId).thenReturn("demo-a");
            var user = new BladeUser();
            user.setTenantId("demo-a");
            new TransactionTemplate(transactions).executeWithoutResult(tx -> {
                tx.setRollbackOnly();
                Role role = new Role();
                role.setRoleName("DEMO");
                role.setRemark("风控审核");
                String id = controller.submitWithGrants(new RoleController.RoleUpdate(role, List.of(), List.of(), List.of())).getData();
                Role edit = new Role();
                edit.setId(Long.valueOf(id));
                assertEquals("风控审核", controller.detail(edit).getData().getRemark());
                assertEquals("风控审核", controller.list(new HashMap<>(), user).getData().get(0).getRemark());
                var selected = controller.select(null, id).getData().get(0);
                assertEquals("DEMO", selected.getRoleName());
                assertFalse(new ObjectMapper().valueToTree(selected).has("remark"));
                edit.setSort(5);
                controller.submit(edit);
                Role lookup = new Role();
                lookup.setId(role.getId());
                assertEquals("风控审核", controller.detail(lookup).getData().getRemark());
                edit.setRemark("");
                controller.submitWithGrants(new RoleController.RoleUpdate(edit, List.of(), List.of(), List.of()));
                assertEquals("", controller.detail(lookup).getData().getRemark());

                auth.when(AuthUtil::getTenantId).thenReturn("demo-b");
                user.setTenantId("demo-b");
                assertTrue(controller.list(new HashMap<>(), user).getData().isEmpty());
                assertThrows(ServiceException.class, () -> controller.detail(lookup));
            });
            Role failed = new Role();
            failed.setRoleName("DEMO");
            failed.setRemark("回滚");
            var update = new RoleController.RoleUpdate(failed, List.of(11L), List.of(), List.of());
            assertThrows(ServiceException.class, () -> controller.submitWithGrants(update));
            assertNotNull(failed.getId());
            assertNull(roles.getById(failed.getId()));
        }
    }
}
