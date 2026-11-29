import type { FieldIssue } from '../../shared/storeSchema';
import type { Product } from '../../shared/types';
import { FieldMessages, inputId, inputName, messagesFor, TextField } from './fields';

interface ProductsFieldsProps {
  products: Product[];
  onChange: (products: Product[]) => void;
  issues: readonly FieldIssue[];
}

/** The product list: name, price text, description and in stock, per row. */
export function ProductsFields({ products, onChange, issues }: ProductsFieldsProps) {
  function update(index: number, change: Partial<Product>) {
    onChange(products.map((product, row) => (row === index ? { ...product, ...change } : product)));
  }

  return (
    <fieldset className="group">
      <legend className="group-title">Products</legend>
      {products.length === 0 && <p className="muted">No products yet.</p>}
      {products.map((product, index) => {
        const stockField = `products.${index}.inStock`;
        const stockId = inputId(stockField);
        return (
          <div className="row-card" key={index} role="group" aria-label={`Product ${index + 1}`}>
            <TextField
              field={`products.${index}.name`}
              label={`Product ${index + 1} name`}
              value={product.name}
              onChange={(name) => update(index, { name })}
              issues={issues}
            />
            <TextField
              field={`products.${index}.price`}
              label={`Product ${index + 1} price`}
              value={product.price}
              onChange={(price) => update(index, { price })}
              issues={issues}
              hint="As you'd write it, e.g. $39.99"
            />
            <TextField
              field={`products.${index}.description`}
              label={`Product ${index + 1} description`}
              value={product.description}
              onChange={(description) => update(index, { description })}
              issues={issues}
              multiline
            />
            <div className="row-actions">
              <label htmlFor={stockId} className="check">
                <input
                  id={stockId}
                  name={inputName(stockField)}
                  type="checkbox"
                  checked={product.inStock}
                  onChange={(event) => update(index, { inStock: event.target.checked })}
                />
                In stock
              </label>
              <button
                type="button"
                className="button button-quiet"
                onClick={() => onChange(products.filter((_, row) => row !== index))}
              >
                Remove product {index + 1}
              </button>
            </div>
          </div>
        );
      })}
      <FieldMessages id="products-error" messages={messagesFor(issues, 'products')} />
      <button
        type="button"
        name="addProduct"
        className="button button-secondary"
        onClick={() => onChange([...products, { name: '', price: '', description: '', inStock: true }])}
      >
        Add product
      </button>
    </fieldset>
  );
}
