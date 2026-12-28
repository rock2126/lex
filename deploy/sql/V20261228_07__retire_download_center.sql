UPDATE blade_menu SET is_deleted = 1
WHERE code = 'download-center' AND path = '/download-center' AND is_deleted = 0;
