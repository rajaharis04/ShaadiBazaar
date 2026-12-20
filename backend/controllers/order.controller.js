const pool = require('../db');
const { sendAdminOrderEmail, sendUserOrderConfirmationEmail } = require('../services/email.service');

const placeOrder = async (req, res) => {
  const { items, payment_method, address, city } = req.body;
  if (!Array.isArray(items) || !items.length || !payment_method || !address || !city) {
    return res.status(400).json({ success: false, message: 'Missing required order fields' });
  }
  if (!['jazzcash', 'easypaisa', 'cod'].includes(payment_method)) {
    return res.status(400).json({ success: false, message: 'Invalid payment method' });
  }

  const quantities = new Map();
  for (const item of items) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(item.product_id || '') ||
        !Number.isInteger(item.quantity) || item.quantity < 1) {
      return res.status(400).json({ success: false, message: 'Order items are invalid' });
    }
    quantities.set(item.product_id, (quantities.get(item.product_id) || 0) + item.quantity);
  }

  const client = await pool.connect();
  let order;
  let orderItems;
  try {
    await client.query('BEGIN');
    const productIds = [...quantities.keys()];
    const { rows: products } = await client.query(
      'SELECT id, name, price, stock FROM products WHERE id = ANY($1::uuid[]) FOR UPDATE',
      [productIds]
    );
    if (products.length !== productIds.length) {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'One or more products are unavailable' });
    }

    let subtotal = 0;
    orderItems = products.map((product) => {
      const quantity = quantities.get(product.id);
      if (product.stock < quantity) {
        throw Object.assign(new Error(`Insufficient stock for ${product.name}`), { status: 409 });
      }
      subtotal += Number(product.price) * quantity;
      return { product_id: product.id, quantity, price: Number(product.price), name: product.name };
    });

    const delivery = subtotal >= 10000 ? 0 : 250;
    const totalAmount = subtotal + delivery;
    const { rows: orders } = await client.query(
      `INSERT INTO orders (user_id, total_amount, payment_method, address, city, status)
       VALUES ($1, $2, $3, $4, $5, 'pending') RETURNING *`,
      [req.user.id, totalAmount, payment_method, address, city]
    );
    order = orders[0];

    for (const item of orderItems) {
      await client.query(
        'INSERT INTO order_items (order_id, product_id, quantity, price) VALUES ($1, $2, $3, $4)',
        [order.id, item.product_id, item.quantity, item.price]
      );
      await client.query(
        'UPDATE products SET stock = stock - $1 WHERE id = $2',
        [item.quantity, item.product_id]
      );
    }
    await client.query('DELETE FROM cart_items WHERE user_id = $1', [req.user.id]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.status === 409) {
      return res.status(409).json({ success: false, message: err.message });
    }
    if (err.code === '23503') {
      return res.status(400).json({ success: false, message: 'One or more products are unavailable' });
    }
    console.error('Order error:', err);
    return res.status(500).json({ success: false, message: 'Failed to place order' });
  } finally {
    client.release();
  }

  sendAdminOrderEmail(order, req.user, orderItems).catch((err) => console.error('SMTP email error:', err));
  sendUserOrderConfirmationEmail(order, req.user, orderItems).catch((err) => console.error('User SMTP email error:', err));
  return res.status(201).json({ success: true, message: 'Order placed successfully!', order });
};

const getMyOrders = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT o.*,
        COALESCE(json_agg(json_build_object(
          'id', oi.id, 'product_id', oi.product_id, 'quantity', oi.quantity, 'price', oi.price,
          'products', json_build_object('name', p.name, 'image_url', p.image_url, 'price', p.price)
        )) FILTER (WHERE oi.id IS NOT NULL), '[]'::json) AS order_items
       FROM orders o
       LEFT JOIN order_items oi ON oi.order_id = o.id
       LEFT JOIN products p ON p.id = oi.product_id
       WHERE o.user_id = $1
       GROUP BY o.id ORDER BY o.created_at DESC`,
      [req.user.id]
    );
    return res.json({ success: true, orders: rows });
  } catch (err) {
    console.error('Get user orders error:', err);
    return res.status(500).json({ success: false, message: 'Failed to retrieve orders' });
  }
};

const getOrderById = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT o.*,
        COALESCE(json_agg(json_build_object(
          'id', oi.id, 'product_id', oi.product_id, 'quantity', oi.quantity, 'price', oi.price,
          'products', json_build_object('name', p.name, 'image_url', p.image_url, 'price', p.price)
        )) FILTER (WHERE oi.id IS NOT NULL), '[]'::json) AS order_items
       FROM orders o
       LEFT JOIN order_items oi ON oi.order_id = o.id
       LEFT JOIN products p ON p.id = oi.product_id
       WHERE o.id = $1 AND o.user_id = $2
       GROUP BY o.id`,
      [req.params.id, req.user.id]
    );
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Order not found' });
    return res.json({ success: true, order: rows[0] });
  } catch (err) {
    console.error('Get order error:', err);
    return res.status(500).json({ success: false, message: 'Failed to retrieve order' });
  }
};

module.exports = { placeOrder, getMyOrders, getOrderById };
