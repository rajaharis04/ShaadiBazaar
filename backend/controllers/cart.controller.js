const pool = require('../db');

const getCart = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT ci.*, to_jsonb(p) AS products
       FROM cart_items ci JOIN products p ON p.id = ci.product_id
       WHERE ci.user_id = $1 ORDER BY ci.created_at`,
      [req.user.id]
    );
    return res.json({ success: true, cart: rows });
  } catch (err) {
    console.error('Get cart error:', err);
    return res.status(500).json({ success: false, message: 'Failed to retrieve cart' });
  }
};

const addToCart = async (req, res) => {
  try {
    const { productId, quantity = 1 } = req.body;
    if (!productId || !Number.isInteger(quantity) || quantity < 1 || quantity > 1000) {
      return res.status(400).json({ success: false, message: 'A valid product ID and quantity are required' });
    }

    const { rows } = await pool.query(
      `INSERT INTO cart_items (user_id, product_id, quantity)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, product_id)
       DO UPDATE SET quantity = cart_items.quantity + EXCLUDED.quantity
       RETURNING *`,
      [req.user.id, productId, quantity]
    );
    return res.status(201).json({ success: true, message: 'Item added to cart', item: rows[0] });
  } catch (err) {
    if (err.code === '23503') {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }
    console.error('Add to cart error:', err);
    return res.status(500).json({ success: false, message: 'Failed to add item to cart' });
  }
};

const updateCartItem = async (req, res) => {
  try {
    const { quantity } = req.body;
    if (!Number.isInteger(quantity) || quantity > 1000) {
      return res.status(400).json({ success: false, message: 'Quantity must be a whole number up to 1000' });
    }

    if (quantity < 1) {
      const { rowCount } = await pool.query(
        'DELETE FROM cart_items WHERE id = $1 AND user_id = $2',
        [req.params.id, req.user.id]
      );
      if (!rowCount) return res.status(404).json({ success: false, message: 'Cart item not found' });
      return res.json({ success: true, message: 'Item removed from cart' });
    }

    const { rows } = await pool.query(
      'UPDATE cart_items SET quantity = $1 WHERE id = $2 AND user_id = $3 RETURNING *',
      [quantity, req.params.id, req.user.id]
    );
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Cart item not found' });
    return res.json({ success: true, message: 'Quantity updated', item: rows[0] });
  } catch (err) {
    console.error('Update cart item error:', err);
    return res.status(500).json({ success: false, message: 'Failed to update cart item' });
  }
};

const removeCartItem = async (req, res) => {
  try {
    const { rowCount } = await pool.query(
      'DELETE FROM cart_items WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (!rowCount) return res.status(404).json({ success: false, message: 'Cart item not found' });
    return res.json({ success: true, message: 'Item removed from cart' });
  } catch (err) {
    console.error('Remove cart item error:', err);
    return res.status(500).json({ success: false, message: 'Failed to remove cart item' });
  }
};

const clearCart = async (req, res) => {
  try {
    await pool.query('DELETE FROM cart_items WHERE user_id = $1', [req.user.id]);
    return res.json({ success: true, message: 'Cart cleared' });
  } catch (err) {
    console.error('Clear cart error:', err);
    return res.status(500).json({ success: false, message: 'Failed to clear cart' });
  }
};

module.exports = { getCart, addToCart, updateCartItem, removeCartItem, clearCart };
