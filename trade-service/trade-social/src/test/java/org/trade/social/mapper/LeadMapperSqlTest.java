package org.trade.social.mapper;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.mapping.BoundSql;
import org.apache.ibatis.mapping.MappedStatement;
import org.junit.jupiter.api.Test;

import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;

class LeadMapperSqlTest {

	@Test
	void getTradeAccountSelectsIsSimulateFromAccountGroup() throws Exception {
		MybatisConfiguration configuration = new MybatisConfiguration();
		String resource = "org/trade/social/mapper/LeadMapper.xml";
		try (InputStream is = Thread.currentThread().getContextClassLoader().getResourceAsStream(resource)) {
			assertNotNull(is, "LeadMapper.xml must be present on classpath");
			XMLMapperBuilder builder = new XMLMapperBuilder(is, configuration, resource, configuration.getSqlFragments());
			builder.parse();
		}

		MappedStatement ms = configuration.getMappedStatement("org.trade.social.mapper.LeadMapper.getTradeAccount");
		assertNotNull(ms);

		Map<String, Object> params = new HashMap<>();
		params.put("tradeAccountId", 1001L);
		params.put("clientId", 2002L);
		params.put("accountGroupId", 3003L);
		BoundSql boundSql = ms.getBoundSql(params);
		String normalizedSql = boundSql.getSql().replaceAll("\\s+", " ").trim();

		assertTrue(normalizedSql.contains("ag.is_simulate"),
			"Expected is_simulate to be selected from trade_account_group alias ag, got: " + normalizedSql);
		assertFalse(normalizedSql.contains("a.is_simulate"),
			"trade_account table has no is_simulate column, got: " + normalizedSql);
	}

	@Test
	void noSocialMapperReferencesIsSimulateOnTradeAccountTable() throws Exception {
		Path mapperDir = Path.of("src/main/java/org/trade/social/mapper");
		assertTrue(Files.isDirectory(mapperDir));
		Pattern badRef = Pattern.compile("\\b(trade_account|a|ta|t)\\.is_simulate\\b");

		List<Path> xmlFiles;
		try (Stream<Path> stream = Files.list(mapperDir)) {
			xmlFiles = stream.filter(p -> p.toString().endsWith(".xml")).toList();
		}
		assertFalse(xmlFiles.isEmpty());

		for (Path xml : xmlFiles) {
			String content = Files.readString(xml);
			assertFalse(badRef.matcher(content).find(),
				"Found invalid trade_account.is_simulate reference in " + xml.getFileName());
		}
	}
}
