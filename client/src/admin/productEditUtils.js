export const categoryIdOf = (category) =>
  typeof category === 'object' && category ? category.id : category || '';

export const buildProductPayload = (form, editingProduct = null) => {
  const payload = {
    name: form.name.trim(),
    description: form.description.trim(),
    sku: form.sku.trim(),
    price: Number(form.price),
    discountPrice: form.discountPrice === '' ? null : Number(form.discountPrice),
    images: form.images
      .filter((image) => image.url.trim())
      .map((image) => ({ url: image.url.trim(), altText: image.altText.trim() })),
    isActive: form.isActive,
    isFeatured: form.isFeatured,
  };

  if (editingProduct) {
    const expectedStockQuantity = Number(editingProduct.stockQuantity ?? 0);
    const stockQuantity = Number(form.stockQuantity);
    if (stockQuantity !== expectedStockQuantity) {
      payload.stockQuantity = stockQuantity;
      payload.expectedStockQuantity = expectedStockQuantity;
    }

    if (form.categoryId !== categoryIdOf(editingProduct.category)) {
      payload.category = form.categoryId || null;
    }
  } else {
    payload.stockQuantity = Number(form.stockQuantity);
    payload.category = form.categoryId || null;
  }

  return payload;
};

export const refreshEditedProductAfterStockConflict = async ({
  productId,
  reloadCurrentList,
  loadProductFallback,
  getRequestGeneration = () => 0,
  setResults,
  setEditingProduct,
  setForm,
}) => {
  const currentList = await reloadCurrentList();
  let latestProduct = currentList?.products?.find((product) => product.id === productId);

  if (!latestProduct && loadProductFallback) {
    const fallbackGeneration = getRequestGeneration();
    latestProduct = await loadProductFallback();
    if (getRequestGeneration() !== fallbackGeneration) return null;
  }
  if (!latestProduct) return null;

  setResults((current) => ({
    ...current,
    products: current.products.map((product) =>
      product.id === productId ? latestProduct : product
    ),
  }));
  setEditingProduct(latestProduct);
  setForm((current) =>
    current ? { ...current, stockQuantity: String(latestProduct.stockQuantity ?? 0) } : current
  );
  return latestProduct;
};
