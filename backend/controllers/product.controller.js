const pool = require('../db');

const PRODUCT_COLUMNS = ['name', 'description', 'price', 'category', 'image_url', 'stock', 'is_featured'];

const getAllProducts = async (req, res) => {
  try {
    const { category, search, min_price, max_price, sort = 'created_at', order = 'desc', featured } = req.query;
    const values = [];
    const filters = [];
    const addFilter = (sql, value) => {
      values.push(value);
      filters.push(sql.replace('?', `$${values.length}`));
    };

    if (category) addFilter('category = ?', category);
    if (featured === 'true') addFilter('is_featured = ?', true);
    if (min_price !== undefined) addFilter('price >= ?', Number(min_price));
    if (max_price !== undefined) addFilter('price <= ?', Number(max_price));
    if (search) addFilter('name ILIKE ?', `%${search}%`);

    const sortColumn = sort === 'price' ? 'price' : 'created_at';
    const direction = order === 'asc' ? 'ASC' : 'DESC';
    const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    const { rows } = await pool.query(
      `SELECT * FROM products ${where} ORDER BY ${sortColumn} ${direction}`,
      values
    );
    return res.json({ success: true, count: rows.length, products: rows });
  } catch (err) {
    console.error('Get products error:', err);
    return res.status(500).json({ success: false, message: 'Failed to retrieve products' });
  }
};

const getProductById = async (req, res) => {
  try {
    const { rows: products } = await pool.query('SELECT * FROM products WHERE id = $1', [req.params.id]);
    if (!products[0]) return res.status(404).json({ success: false, message: 'Product not found' });

    const { rows: reviews } = await pool.query(
      `SELECT r.*, json_build_object('name', u.name) AS users
       FROM reviews r LEFT JOIN users u ON u.id = r.user_id
       WHERE r.product_id = $1 ORDER BY r.created_at DESC`,
      [req.params.id]
    );
    return res.json({ success: true, product: products[0], reviews });
  } catch (err) {
    console.error('Get product error:', err);
    return res.status(500).json({ success: false, message: 'Failed to retrieve product' });
  }
};

const createProduct = async (req, res) => {
  try {
    const { name, description, price, category, image_url, stock = 10, is_featured = false } = req.body;
    if (!name || price === undefined || !category) {
      return res.status(400).json({ success: false, message: 'Name, price, and category are required' });
    }

    const { rows } = await pool.query(
      `INSERT INTO products (name, description, price, category, image_url, stock, is_featured)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [name, description || null, price, category, image_url || null, stock, is_featured]
    );
    return res.status(201).json({ success: true, message: 'Product created', product: rows[0] });
  } catch (err) {
    console.error('Create product error:', err);
    return res.status(500).json({ success: false, message: 'Failed to create product' });
  }
};

const updateProduct = async (req, res) => {
  try {
    const { rows } = await updateRow('products', PRODUCT_COLUMNS, req.params.id, req.body);
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Product not found' });
    return res.json({ success: true, message: 'Product updated', product: rows[0] });
  } catch (err) {
    console.error('Update product error:', err);
    return res.status(500).json({ success: false, message: 'Failed to update product' });
  }
};

const deleteProduct = async (req, res) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM products WHERE id = $1', [req.params.id]);
    if (!rowCount) return res.status(404).json({ success: false, message: 'Product not found' });
    return res.json({ success: true, message: 'Product deleted' });
  } catch (err) {
    console.error('Delete product error:', err);
    return res.status(500).json({ success: false, message: 'Failed to delete product' });
  }
};

const addReview = async (req, res) => {
  try {
    const { rating, comment } = req.body;
    const { rows } = await pool.query(
      `INSERT INTO reviews (user_id, product_id, rating, comment)
       VALUES ($1, $2, $3, $4)
       RETURNING *, (SELECT json_build_object('name', name) FROM users WHERE id = $1) AS users`,
      [req.user.id, req.params.id, rating, comment || '']
    );
    return res.status(201).json({ success: true, review: rows[0] });
  } catch (err) {
    console.error('Add product review error:', err);
    return res.status(500).json({ success: false, message: 'Failed to add review' });
  }
};

async function updateRow(table, allowedColumns, id, updates) {
  const entries = Object.entries(updates).filter(([key, value]) => allowedColumns.includes(key) && value !== undefined);
  if (!entries.length) {
    return pool.query(`SELECT * FROM ${table} WHERE id = $1`, [id]);
  }

  const values = entries.map(([, value]) => value);
  values.push(id);
  const setClause = entries.map(([key], index) => `${key} = $${index + 1}`).join(', ');
  return pool.query(
    `UPDATE ${table} SET ${setClause} WHERE id = $${values.length} RETURNING *`,
    values
  );
}

module.exports = { getAllProducts, getProductById, createProduct, updateProduct, deleteProduct, addReview };
