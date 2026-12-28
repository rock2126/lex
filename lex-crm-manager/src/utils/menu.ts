import { MenuDataItem } from '@ant-design/pro-components'

import { ILanguage } from '@/constants/enum'

import { getPathname, replacePathnameLng } from './navigator'

/**
 * 以服务端菜单为基准，过滤本地需要的菜单
 * @param menuData 服务端动态菜单
 * @param defaultMenuData 本地/config/routes.ts 定义的静态菜单
 * @param lng 当前语言
 * @returns MenutData[]
 */
export const getMenuData = (menuData: User.MenuItem[], defaultMenuData: MenuDataItem[], lng: ILanguage) => {
  const localRoutes = new Map<string, MenuDataItem>()
  const indexRoutes = (routes: MenuDataItem[]) => {
    for (const route of routes) {
      if (route.hideInMenu) continue
      if (route.path && route.code) localRoutes.set(route.code, route)
      const nested = route.routes || route.children
      if (nested?.length && !route.hideChildrenInMenu) indexRoutes(nested)
    }
  }
  indexRoutes(defaultMenuData)

  const formatMenus = (items: MenuDataItem[]): MenuDataItem[] =>
    items.flatMap((item) => {
      const route = item.code && localRoutes.get(getPathname(item.code))
      if (!route || item.hideInMenu || item.disabled) return []
      const children = formatMenus(item.children || item.routes || [])
      if ((route.routes?.length || route.children?.length) && !route.hideChildrenInMenu && !children.length) return []
      const path = item.path?.includes(':lng') ? item.path.replace(':lng', lng) : item.path && replacePathnameLng(item.path, lng)
      return [{ ...item, name: item.alias || route.name, icon: route.icon, path, children, routes: undefined }]
    })

  return formatMenus(menuData)
}

/**
 * 提取菜单权限编码
 * @param menuItems
 * @returns code[]
 */
export const extractMenuCodes = (menuItems: MenuDataItem[]) => {
  const codes: string[] = []

  const traverse = (items: MenuDataItem[]) => {
    for (const item of items) {
      if (item.code) {
        codes.push(item.code)
      }
      if (item.routes) {
        traverse(item.routes)
      }
      if (item.children) {
        traverse(item.children)
      }
    }
  }

  traverse(menuItems)
  return codes
}
