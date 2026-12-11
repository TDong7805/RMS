import { api } from '@/lib/http';
import type { WebsiteContent, WebsiteContentInput, WebsiteMenuCategory } from '@/types';

/* Cấu hình website khách hàng — chỉ Quản lý nhà hàng (Cấu hình hệ thống → tab Website khách hàng). */

export const getWebsiteContent = () => api.get<WebsiteContent>('/api/website/content');

export const updateWebsiteContent = (input: WebsiteContentInput) => api.put<WebsiteContent>('/api/website/content', input);

export const getWebsiteMenu = () => api.get<WebsiteMenuCategory[]>('/api/website/menu');

export const setWebsiteCategoryVisible = ({ id, visible }: { id: string; visible: boolean }) =>
  api.patch<WebsiteMenuCategory[]>(`/api/website/menu/categories/${encodeURIComponent(id)}`, { visible });

export const setWebsiteDishVisible = ({ id, visible }: { id: string; visible: boolean }) =>
  api.patch<WebsiteMenuCategory[]>(`/api/website/menu/dishes/${encodeURIComponent(id)}`, { visible });
