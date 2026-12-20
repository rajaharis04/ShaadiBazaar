const pool = require('../db');

const getReviews = async (req, res) => {
  try {
    const { type, id } = req.params;
    if (type !== 'product' && type !== 'service') {
      return res.status(400).json({ success: false, message: 'Invalid review type' });
    }
    const column = type === 'product' ? 'product_id' : 'service_id';
    const { rows } = await pool.query(
      `SELECT r.*, json_build_object('name', u.name) AS users
       FROM reviews r LEFT JOIN users u ON u.id = r.user_id
       WHERE r.${column} = $1 ORDER BY r.created_at DESC`,
      [id]
    );
    return res.json({ success: true, reviews: rows });
  } catch (err) {
    console.error('Get reviews error:', err);
    return res.status(500).json({ success: false, message: 'Failed to retrieve reviews' });
  }
};

const addReview = async (req, res) => {
  try {
    const { type, id } = req.params;
    const rating = Number.parseInt(req.body.rating, 10);
    if (type !== 'product' && type !== 'service') {
      return res.status(400).json({ success: false, message: 'Invalid review type' });
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ success: false, message: 'Rating must be between 1 and 5' });
    }

    const column = type === 'product' ? 'product_id' : 'service_id';
    const { rows } = await pool.query(
      `INSERT INTO reviews (user_id, ${column}, rating, comment)
       VALUES ($1, $2, $3, $4)
       RETURNING *, (SELECT json_build_object('name', name) FROM users WHERE id = $1) AS users`,
      [req.user.id, id, rating, req.body.comment || '']
    );

    if (type === 'service') {
      const { rows: averages } = await pool.query(
        'SELECT AVG(rating)::numeric(3,1) AS rating FROM reviews WHERE service_id = $1',
        [id]
      );
      await pool.query('UPDATE services SET rating = $1 WHERE id = $2', [averages[0].rating, id]);
    }
    return res.status(201).json({ success: true, message: 'Review posted successfully!', review: rows[0] });
  } catch (err) {
    console.error('Add review error:', err);
    return res.status(500).json({ success: false, message: 'Failed to add review' });
  }
};

module.exports = { getReviews, addReview };
