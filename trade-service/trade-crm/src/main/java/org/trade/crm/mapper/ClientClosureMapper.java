package org.trade.crm.mapper;

import org.apache.ibatis.annotations.Param;

public interface ClientClosureMapper {
	Long lockClient(@Param("tenant") String tenant, @Param("client") long client, @Param("operator") Long operator);
	Long pending(@Param("tenant") String tenant, @Param("client") long client);
	boolean blocked(@Param("client") long client);
	int request(@Param("id") long id, @Param("tenant") String tenant, @Param("client") long client, @Param("actor") long actor);
	int resolve(@Param("tenant") String tenant, @Param("client") long client, @Param("id") long id,
		@Param("actor") long actor, @Param("cancel") boolean cancel);
	int closeUser(@Param("tenant") String tenant, @Param("client") long client);
	java.util.List<Long> lockAccounts(@Param("client") long client);
	int retireDemo(@Param("client") long client);
}
