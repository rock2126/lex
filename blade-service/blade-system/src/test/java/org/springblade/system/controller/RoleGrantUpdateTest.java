package org.springblade.system.controller;

import org.junit.jupiter.api.Test;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.system.entity.Role;
import org.springblade.system.service.IRoleService;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class RoleGrantUpdateTest {
    @Test void failedGrantThrowsInsideTransactionAndUsesSavedId() throws Exception {
        var service = mock(IRoleService.class);
        var controller = new RoleController(service);
        Role role = new Role();
        when(service.submit(role)).thenAnswer(call -> {
            role.setId(123L);
            return true;
        });
        var request = new RoleController.RoleUpdate(role, List.of(11L), List.of(22L), List.of(33L));
        try (var auth = mockStatic(AuthUtil.class)) {
            auth.when(AuthUtil::getTenantId).thenReturn("tenant");
            assertThrows(ServiceException.class, () -> controller.submitWithGrants(request));
            verify(service).grant(List.of(123L), List.of(11L), List.of(22L), List.of(33L));
            assertNotNull(RoleController.class.getMethod("submitWithGrants", RoleController.RoleUpdate.class)
                    .getAnnotation(Transactional.class));
        }
    }

    @Test void cannotReplaceAnotherTenantsPermissions() {
        var service = mock(IRoleService.class);
        var controller = new RoleController(service);
        Role role = new Role();
        role.setId(456L);
        role.setTenantId("other");
        role.setRemark("DEMO");
        when(service.getById(456L)).thenReturn(role);
        try (var auth = mockStatic(AuthUtil.class)) {
            auth.when(AuthUtil::getTenantId).thenReturn("tenant");
            assertThrows(ServiceException.class, () -> controller.submit(role));
            assertThrows(ServiceException.class, () -> controller.submitWithGrants(
                    new RoleController.RoleUpdate(role, List.of(), List.of(), List.of())));
            verify(service, never()).submit(any());
        }
    }
}
