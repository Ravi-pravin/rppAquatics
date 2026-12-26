import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getApiErrorMessage } from '../api/errors.js';
import { listCategories } from '../api/categoryApi.js';
import { getProductBySlug } from '../api/productApi.js';
import PageIntro from '../components/PageIntro.jsx';
import AddToCartButton from '../components/AddToCartButton.jsx';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { APP_NAME } from '../utils/constants.js';
import { formatPrice, getProductPrice, getStockLabel } from '../utils/catalog.js';
import { resolveImageUrl } from '../utils/imageUrl.js';
import { FISH_PACK_OPTIONS, getPackUnits, isFishCategory } from '../utils/packOptions.js';

export default function ProductDetailPage() {
  const { slug = '' } = useParams();
  const [product, setProduct] = useState(null);
  const [categories, setCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [notFound, setNotFound] = useState(false);
  const [selectedImage, setSelectedImage] = useState('');
  const [packOption, setPackOption] = useState('single');

  useDocumentTitle(product ? `${product.name} | ${APP_NAME}` : `Product | ${APP_NAME}`);

  useEffect(() => {
    let isActive = true;

    const load = async () => {
      setIsLoading(true);
      setError('');
      setNotFound(false);

      try {
        const [productResult, categoriesResult] = await Promise.allSettled([
          getProductBySlug(slug),
          listCategories({ page: 1, limit: 50, sort: 'name' }),
        ]);

        if (!isActive) return;

        if (productResult.status === 'fulfilled') {
          setProduct(productResult.value);
          setSelectedImage(productResult.value?.images?.[0]?.url || '');
        } else {
          const status = productResult.reason?.response?.status;
          if (status === 404) {
            setNotFound(true);
            setProduct(null);
          } else {
            setError(getApiErrorMessage(productResult.reason, 'Unable to load this product.'));
            setProduct(null);
          }
        }

        if (categoriesResult.status === 'fulfilled') {
          setCategories(Array.isArray(categoriesResult.value.categories) ? categoriesResult.value.categories : []);
        } else {
          setCategories([]);
        }
      } finally {
        if (isActive) {
          setIsLoading(false);
        }
      }
    };

    load();

    return () => {
      isActive = false;
    };
  }, [slug]);

  const categoryName = useMemo(() => {
    if (!product?.category) return null;
    return categories.find((category) => category.id === product.category)?.name || null;
  }, [categories, product]);

  const categorySlug = useMemo(() => {
    if (!product?.category) return null;
    return categories.find((category) => category.id === product.category)?.slug || null;
  }, [categories, product]);

  const price = getProductPrice(product);
  const stock = getStockLabel(product);
  const images = Array.isArray(product?.images) ? product.images : [];
  const showFishPacks = isFishCategory(categoryName, categorySlug);
  const activePack = showFishPacks ? packOption : 'single';
  const packUnits = getPackUnits(activePack);
  const stockQuantity = Number(product?.stockQuantity) || 0;
  const displayCurrentPrice = price.current * packUnits;
  const displayOriginalPrice = price.hasDiscount ? price.original * packUnits : null;

  return (
    <div className="container">
      <p className="breadcrumb">
        <Link to="/products">Products</Link>
        <span aria-hidden="true"> / </span>
        <span>{product?.name || 'Product details'}</span>
      </p>

      {isLoading ? (
        <div className="card catalog-state" role="status" aria-live="polite">
          <p>Loading product...</p>
        </div>
      ) : null}

      {!isLoading && error ? <p className="form-message form-message-error" role="alert">{error}</p> : null}

      {!isLoading && notFound ? (
        <section className="card catalog-state" aria-labelledby="product-not-found">
          <p className="eyebrow">Not found</p>
          <h1 id="product-not-found">Product not found</h1>
          <p className="muted">The product you are looking for may be unavailable or no longer exists.</p>
          <Link className="button button-primary" to="/products">
            Browse products
          </Link>
        </section>
      ) : null}

      {!isLoading && !error && !notFound && product ? (
        <>
          <PageIntro
            eyebrow={categoryName || 'Product'}
            title={product.name}
            description={product.isFeatured ? 'Featured product' : undefined}
          />

          <section className="product-detail card" aria-label="Product details">
            <div className="product-detail-media">
              <div className="product-detail-image-wrap">
                {selectedImage ? (
                  <img src={resolveImageUrl(selectedImage)} alt={product.name} className="product-detail-image" />
                ) : (
                  <div className="product-image-placeholder product-image-placeholder-large" aria-hidden="true">
                    <span>RPP</span>
                  </div>
                )}
              </div>

              {images.length > 1 ? (
                <div className="product-thumbnails" aria-label="Product images">
                  {images.map((image, index) => (
                    <button
                      key={`${image.url}-${index}`}
                      type="button"
                      className={`product-thumbnail${selectedImage === image.url ? ' is-selected' : ''}`}
                      onClick={() => setSelectedImage(image.url)}
                      aria-label={`Show image ${index + 1}`}
                      aria-pressed={selectedImage === image.url}
                    >
                      <img src={resolveImageUrl(image.url)} alt={image.altText || `${product.name} image ${index + 1}`} loading="lazy" />
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="product-detail-content">
              <div className="product-price-row product-price-row-large" aria-label="Price">
                <span className="product-price-current">{formatPrice(displayCurrentPrice)}</span>
                {displayOriginalPrice !== null ? (
                  <span className="product-price-original">{formatPrice(displayOriginalPrice)}</span>
                ) : null}
              </div>

              <p className={`product-stock ${stock.inStock ? 'is-in-stock' : 'is-out-of-stock'}`}>
                {stock.label}
              </p>

              {showFishPacks ? (
                <div className="product-detail-packs" role="group" aria-label="Select fish option">
                  <p className="product-detail-packs-label">Choose option</p>
                  <div className="pack-selector pack-selector-detail">
                    {FISH_PACK_OPTIONS.map((option) => {
                      const disabled = stockQuantity > 0 && stockQuantity < option.units;
                      const isSelected = activePack === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          className={isSelected ? 'pack-option-btn pack-option-btn-lg is-selected' : 'pack-option-btn pack-option-btn-lg'}
                          aria-pressed={isSelected}
                          disabled={disabled}
                          onClick={() => setPackOption(option.id)}
                        >
                          <strong>{option.label}</strong>
                          <span className="pack-option-detail">
                            {option.detail} · {formatPrice(price.current * option.units)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <AddToCartButton product={product} packOption={activePack} />

              <div className="product-detail-section">
                <h2>Description</h2>
                <p className="product-description">{product.description}</p>
              </div>

              <dl className="product-meta">
                <div>
                  <dt>Category</dt>
                  <dd>
                    {product.category ? (
                      <Link to={`/products?category=${encodeURIComponent(categorySlug || product.category)}`}>
                        {categoryName || 'View category'}
                      </Link>
                    ) : (
                      'Uncategorized'
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Availability</dt>
                  <dd>{stock.inStock ? 'Available' : 'Currently unavailable'}</dd>
                </div>
              </dl>

              <div className="account-actions">
                <Link className="button button-secondary" to="/products">
                  Back to products
                </Link>
              </div>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}