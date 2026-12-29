UPDATE bladex.blade_dict_biz
SET dict_key = 'LEX', dict_value = CASE WHEN CAST(dict_value AS BINARY) = CAST('{"title":"VTS","desc":"VTS","serviceUrl":"https://client.vts.io","logoUrl":"https://file.vts.io/trade/upload/20241118/36d62e6beb5453a062fc17feed6dbc20.png"}' AS BINARY)
    THEN '{"title":"LEX","desc":"LEX","serviceUrl":"https://client.vtstrade.com","logoUrl":"https://file.vtstrade.com/trade/upload/20241118/36d62e6beb5453a062fc17feed6dbc20.png"}'
    ELSE dict_value END
WHERE id = 1842912534792318977
  AND tenant_id = '000000'
  AND code = 'service_provider'
  AND dict_key = 'VTS'
  AND is_deleted = 0;
