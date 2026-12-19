export const ADMIN_CATEGORY_PAGE_SIZE = 10;

export const buildAdminCategoryQuery = (page, search) => ({
  page,
  limit: ADMIN_CATEGORY_PAGE_SIZE,
  search,
  status: 'active',
  sort: 'name',
});

export const getRetainedCategoryOption = (selectedCategory, categories) => {
  if (!selectedCategory) return null;
  return categories.some((category) => category.id === selectedCategory.id)
    ? null
    : selectedCategory;
};
