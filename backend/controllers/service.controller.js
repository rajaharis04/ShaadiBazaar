const pool = require('../db');

const SERVICE_COLUMNS = ['title', 'provider_name', 'category', 'city', 'price_per_day', 'description', 'image_url', 'rating'];

const getAllServices = async (req, res) => {
  try {
    const { category, city, min_price, max_price, sort = 'rating', order = 'desc' } = req.query;
    const values = [];
    const filters = [];
    const addFilter = (column, value, operator = '=') => {
      values.push(value);
      filters.push(`${column} ${operator} $${values.length}`);
    };

    if (category) addFilter('category', category);
    if (city) addFilter('city', `%${city}%`, 'ILIKE');
    if (min_price !== undefined) addFilter('price_per_day', Number(min_price), '>=');
    if (max_price !== undefined) addFilter('price_per_day', Number(max_price), '<=');

    const sortColumn = sort === 'price' ? 'price_per_day' : sort === 'rating' ? 'rating' : 'created_at';
    const direction = order === 'asc' ? 'ASC' : 'DESC';
    const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    const { rows } = await pool.query(
      `SELECT * FROM services ${where} ORDER BY ${sortColumn} ${direction}`,
      values
    );
    return res.json({ success: true, count: rows.length, services: rows });
  } catch (err) {
    console.error('Get services error:', err);
    return res.status(500).json({ success: false, message: 'Failed to retrieve services' });
  }
};

const getServiceById = async (req, res) => {
  try {
    const { rows: services } = await pool.query('SELECT * FROM services WHERE id = $1', [req.params.id]);
    if (!services[0]) return res.status(404).json({ success: false, message: 'Service not found' });

    const { rows: reviews } = await pool.query(
      `SELECT r.*, json_build_object('name', u.name) AS users
       FROM reviews r LEFT JOIN users u ON u.id = r.user_id
       WHERE r.service_id = $1 ORDER BY r.created_at DESC`,
      [req.params.id]
    );
    return res.json({ success: true, service: services[0], reviews });
  } catch (err) {
    console.error('Get service error:', err);
    return res.status(500).json({ success: false, message: 'Failed to retrieve service' });
  }
};

const createService = async (req, res) => {
  try {
    const { title, provider_name, category, city, price_per_day, description, image_url, rating = 4 } = req.body;
    if (!title || !provider_name || !category || !city || price_per_day === undefined) {
      return res.status(400).json({ success: false, message: 'Required fields missing' });
    }

    const { rows } = await pool.query(
      `INSERT INTO services (title, provider_name, category, city, price_per_day, description, image_url, rating)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [title, provider_name, category, city, price_per_day, description || null, image_url || null, rating]
    );
    return res.status(201).json({ success: true, service: rows[0] });
  } catch (err) {
    console.error('Create service error:', err);
    return res.status(500).json({ success: false, message: 'Failed to create service' });
  }
};

const updateService = async (req, res) => {
  try {
    const entries = Object.entries(req.body)
      .filter(([key, value]) => SERVICE_COLUMNS.includes(key) && value !== undefined);
    const values = entries.map(([, value]) => value);
    if (!entries.length) {
      const { rows } = await pool.query('SELECT * FROM services WHERE id = $1', [req.params.id]);
      if (!rows[0]) return res.status(404).json({ success: false, message: 'Service not found' });
      return res.json({ success: true, service: rows[0] });
    }

    values.push(req.params.id);
    const setClause = entries.map(([key], index) => `${key} = $${index + 1}`).join(', ');
    const { rows } = await pool.query(
      `UPDATE services SET ${setClause} WHERE id = $${values.length} RETURNING *`,
      values
    );
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Service not found' });
    return res.json({ success: true, service: rows[0] });
  } catch (err) {
    console.error('Update service error:', err);
    return res.status(500).json({ success: false, message: 'Failed to update service' });
  }
};

const deleteService = async (req, res) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM services WHERE id = $1', [req.params.id]);
    if (!rowCount) return res.status(404).json({ success: false, message: 'Service not found' });
    return res.json({ success: true, message: 'Service deleted' });
  } catch (err) {
    console.error('Delete service error:', err);
    return res.status(500).json({ success: false, message: 'Failed to delete service' });
  }
};

const addReview = async (req, res) => {
  try {
    const { rating, comment } = req.body;
    const { rows } = await pool.query(
      `INSERT INTO reviews (user_id, service_id, rating, comment)
       VALUES ($1, $2, $3, $4)
       RETURNING *, (SELECT json_build_object('name', name) FROM users WHERE id = $1) AS users`,
      [req.user.id, req.params.id, rating, comment || '']
    );
    const { rows: average } = await pool.query(
      'SELECT AVG(rating)::numeric(3,1) AS rating FROM reviews WHERE service_id = $1',
      [req.params.id]
    );
    await pool.query('UPDATE services SET rating = $1 WHERE id = $2', [average[0].rating, req.params.id]);
    return res.status(201).json({ success: true, message: 'Review posted successfully!', review: rows[0] });
  } catch (err) {
    console.error('Add service review error:', err);
    return res.status(500).json({ success: false, message: 'Failed to add review' });
  }
};

module.exports = { getAllServices, getServiceById, createService, updateService, deleteService, addReview };
