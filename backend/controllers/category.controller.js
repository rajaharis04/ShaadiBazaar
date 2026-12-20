const pool = require('../db');

const getAllCategories = async (req, res) => {
  try {
    const values = [];
    let where = '';
    if (req.query.type) {
      values.push(req.query.type);
      where = 'WHERE type = $1';
    }
    const { rows } = await pool.query(`SELECT * FROM categories ${where} ORDER BY name`, values);
    return res.json({ success: true, count: rows.length, categories: rows });
  } catch (err) {
    console.error('Get categories error:', err);
    return res.status(500).json({ success: false, message: 'Failed to retrieve categories' });
  }
};

const createCategory = async (req, res) => {
  try {
    const { key, name, type } = req.body;
    if (!key || !name || !['product', 'service'].includes(type)) {
      return res.status(400).json({ success: false, message: 'Key, name, and a valid type are required' });
    }
    const formattedKey = key.toLowerCase().trim().replace(/\s+/g, '_');
    const { rows } = await pool.query(
      'INSERT INTO categories (key, name, type) VALUES ($1, $2, $3) RETURNING *',
      [formattedKey, name.trim(), type]
    );
    return res.status(201).json({ success: true, message: 'Category created', category: rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(400).json({ success: false, message: 'A category with this key already exists' });
    }
    console.error('Create category error:', err);
    return res.status(500).json({ success: false, message: 'Failed to create category' });
  }
};

const updateCategory = async (req, res) => {
  try {
    const { name, type } = req.body;
    if (!name || !['product', 'service'].includes(type)) {
      return res.status(400).json({ success: false, message: 'Name and a valid type are required' });
    }
    const { rows } = await pool.query(
      'UPDATE categories SET name = $1, type = $2 WHERE key = $3 RETURNING *',
      [name.trim(), type, req.params.key]
    );
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Category not found' });
    return res.json({ success: true, message: 'Category updated', category: rows[0] });
  } catch (err) {
    console.error('Update category error:', err);
    return res.status(500).json({ success: false, message: 'Failed to update category' });
  }
};

const deleteCategory = async (req, res) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM categories WHERE key = $1', [req.params.key]);
    if (!rowCount) return res.status(404).json({ success: false, message: 'Category not found' });
    return res.json({ success: true, message: 'Category deleted' });
  } catch (err) {
    console.error('Delete category error:', err);
    return res.status(500).json({ success: false, message: 'Failed to delete category' });
  }
};

module.exports = { getAllCategories, createCategory, updateCategory, deleteCategory };
