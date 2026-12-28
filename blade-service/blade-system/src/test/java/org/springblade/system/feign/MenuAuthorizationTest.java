package org.springblade.system.feign;

import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.Test;
import org.springblade.core.secure.BladeUser;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.core.tool.utils.WebUtil;
import org.springblade.system.cache.ApiScopeCache;
import org.springblade.system.cache.SysCache;
import org.springblade.system.config.ScopeConfiguration;
import org.springblade.system.entity.Menu;
import org.springblade.system.entity.TenantPackage;
import org.springblade.system.mapper.MenuMapper;
import org.springblade.system.service.impl.MenuServiceImpl;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.mockStatic;
import static org.mockito.Mockito.when;

class MenuAuthorizationTest {
	private final MenuMapper mapper = mock(MenuMapper.class);
	private final MenuServiceImpl menus = new MenuServiceImpl(null, null, null) {
		{ baseMapper = mapper; }
	};

	@Test
	void onlyRoleMenusInTheTenantPackageAuthorizeAccess() {
		BladeUser user = new BladeUser();
		user.setRoleId("12,34");
		user.setTenantId("tenant-a");
		TenantPackage plan = new TenantPackage();
		plan.setId(10L);
		plan.setMenuId("2,3");
		Menu customers = menu(1L, 0L, "customer:list");
		Menu accounts = menu(2L, 0L, "customer:account");
		Menu report = menu(3L, 0L, "payment:customer-report");
		when(mapper.allMenu()).thenReturn(List.of(customers, accounts, report));
		when(mapper.roleMenuByRoleId(List.of(12L, 34L))).thenReturn(List.of(customers, accounts, report));

		try (var web = mockStatic(WebUtil.class);
			 var auth = mockStatic(AuthUtil.class);
			 var sys = mockStatic(SysCache.class);
			 var api = mockStatic(ApiScopeCache.class)) {
			web.when(WebUtil::getRequest).thenReturn(mock(HttpServletRequest.class));
			auth.when(AuthUtil::getUser).thenReturn(user);
			auth.when(AuthUtil::hasAuth).thenReturn(true);
			auth.when(AuthUtil::getTenantId).thenReturn(user.getTenantId());
			auth.when(AuthUtil::isAdministrator).thenReturn(true);
			sys.when(() -> SysCache.getTenantPackage("tenant-a")).thenReturn(plan);
			api.when(() -> ApiScopeCache.permissionCode("crm:client:remove", "12,34"))
				.thenReturn(List.of("crm:client:remove"));
			var permissions = new ScopeConfiguration().permissionHandler(new ApiScopeClient(null, menus));
			assertTrue(permissions.hasMenu("customer:list,customer:account"));
			assertTrue(permissions.hasMenu("payment:customer-report"));
			assertFalse(permissions.hasMenu("customer:list"));
			assertFalse(permissions.hasMenu("customer"));
			assertFalse(permissions.hasPermission("payment:customer-report"));
			assertTrue(permissions.hasPermission("crm:client:remove"));
			assertFalse(permissions.hasMenu("crm:client:remove"));
			user.setRoleId("99");
			assertFalse(permissions.hasMenu("payment:customer-report"));
		}
	}

	@Test
	void aGrantedButtonIncludesItsParentButNotItsSibling() {
		BladeUser user = new BladeUser();
		user.setRoleId("34");
		user.setTenantId("tenant-b");
		Menu email = menu(4L, 0L, "msg:email");
		Menu edit = menu(5L, 4L, "msg:email:edit-template");
		edit.setCategory(2);
		when(mapper.allMenu()).thenReturn(List.of(email));
		when(mapper.roleMenuByRoleId(List.of(34L))).thenReturn(List.of(edit));

		try (var auth = mockStatic(AuthUtil.class); var sys = mockStatic(SysCache.class)) {
			auth.when(AuthUtil::getUser).thenReturn(user);
			auth.when(AuthUtil::getTenantId).thenReturn(user.getTenantId());
			assertTrue(menus.hasMenu("msg:email:edit-template"));
			assertTrue(menus.hasMenu("missing, msg:email "));
			assertFalse(menus.hasMenu("msg:email:add-template"));
			assertFalse(menus.hasMenu(" , "));
			user.setTenantId(null);
			assertFalse(menus.hasMenu("msg:email"));
		}
	}

	private static Menu menu(long id, long parentId, String code) {
		Menu menu = new Menu();
		menu.setId(id);
		menu.setParentId(parentId);
		menu.setCategory(1);
		menu.setCode(code);
		menu.setSort(1);
		return menu;
	}
}
