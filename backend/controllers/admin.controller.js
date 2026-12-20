const pool = require('../db');
const {
  sendUserOrderStatusUpdateEmail,
  sendUserBookingStatusUpdateEmail
} = require('../services/email.service');

const ORDER_SELECT = `SELECT o.*,
  json_build_object('name', u.name, 'email', u.email, 'phone', u.phone) AS users,
  COALESCE(json_agg(json_build_object(
    'quantity', oi.quantity, 'price', oi.price,
    'products', json_build_object('name', p.name)
  )) FILTER (WHERE oi.id IS NOT NULL), '[]'::json) AS order_items
  FROM orders o
  JOIN users u ON u.id = o.user_id
  LEFT JOIN order_items oi ON oi.order_id = o.id
  LEFT JOIN products p ON p.id = oi.product_id`;

const BOOKING_SELECT = `SELECT b.*,
  json_build_object('name', u.name, 'email', u.email, 'phone', u.phone) AS users,
  json_build_object('title', s.title, 'provider_name', s.provider_name,
    'category', s.category, 'city', s.city) AS services
  FROM bookings b
  JOIN users u ON u.id = b.user_id
  JOIN services s ON s.id = b.service_id`;

const getStats = async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT
        (SELECT COUNT(*) FROM users) AS total_users,
        (SELECT COUNT(*) FROM products) AS total_products,
        (SELECT COUNT(*) FROM services) AS total_services,
        (SELECT COUNT(*) FROM orders) AS total_orders,
        (SELECT COUNT(*) FROM bookings) AS total_bookings,
        COALESCE((SELECT SUM(total_amount) FROM orders WHERE status = 'confirmed'), 0) AS total_revenue`
    );
    const stats = rows[0];
    return res.json({
      success: true,
      stats: {
        totalUsers: Number(stats.total_users),
        totalProducts: Number(stats.total_products),
        totalServices: Number(stats.total_services),
        totalOrders: Number(stats.total_orders),
        totalBookings: Number(stats.total_bookings),
        totalRevenue: Number(stats.total_revenue)
      }
    });
  } catch (err) {
    console.error('Get admin stats error:', err);
    return res.status(500).json({ success: false, message: 'Failed to retrieve statistics' });
  }
};

const getAllOrders = async (_req, res) => {
  try {
    const { rows } = await pool.query(`${ORDER_SELECT} GROUP BY o.id, u.id ORDER BY o.created_at DESC`);
    return res.json({ success: true, orders: rows });
  } catch (err) {
    console.error('Get admin orders error:', err);
    return res.status(500).json({ success: false, message: 'Failed to retrieve orders' });
  }
};

const updateOrderStatus = async (req, res) => {
  try {
    const { status } = req.body;
    if (!['pending', 'confirmed', 'delivered', 'cancelled'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid order status' });
    }

    const { rows } = await pool.query(
      'UPDATE orders SET status = $1 WHERE id = $2 RETURNING *',
      [status, req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Order not found' });
    const order = rows[0];

    const { rows: users } = await pool.query(
      'SELECT id, name, email, phone, city, role FROM users WHERE id = $1',
      [order.user_id]
    );
    if (users[0]) {
      sendUserOrderStatusUpdateEmail(order, users[0]).catch((err) => {
        console.error('Failed to send order status email:', err);
      });
    }
    return res.json({ success: true, order });
  } catch (err) {
    console.error('Update order status error:', err);
    return res.status(500).json({ success: false, message: 'Failed to update order status' });
  }
};

const getAllBookings = async (_req, res) => {
  try {
    const { rows } = await pool.query(`${BOOKING_SELECT} ORDER BY b.created_at DESC`);
    return res.json({ success: true, bookings: rows });
  } catch (err) {
    console.error('Get admin bookings error:', err);
    return res.status(500).json({ success: false, message: 'Failed to retrieve bookings' });
  }
};

const updateBookingStatus = async (req, res) => {
  try {
    const { status } = req.body;
    if (!['pending', 'confirmed', 'cancelled'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid booking status' });
    }

    const { rows } = await pool.query(
      'UPDATE bookings SET status = $1 WHERE id = $2 RETURNING *',
      [status, req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Booking not found' });

    const { rows: bookings } = await pool.query(`${BOOKING_SELECT} WHERE b.id = $1`, [req.params.id]);
    const booking = bookings[0];
    sendUserBookingStatusUpdateEmail(booking, booking.users).catch((err) => {
      console.error('Failed to send booking status email:', err);
    });
    return res.json({ success: true, booking });
  } catch (err) {
    console.error('Update booking status error:', err);
    return res.status(500).json({ success: false, message: 'Failed to update booking status' });
  }
};

const getAllUsers = async (_req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, name, email, phone, city, role, created_at FROM users ORDER BY created_at DESC'
    );
    return res.json({ success: true, users: rows });
  } catch (err) {
    console.error('Get admin users error:', err);
    return res.status(500).json({ success: false, message: 'Failed to retrieve users' });
  }
};

module.exports = {
  getStats,
  getAllOrders,
  updateOrderStatus,
  getAllBookings,
  updateBookingStatus,
  getAllUsers
};
