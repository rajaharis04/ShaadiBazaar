const pool = require('../db');
const { sendAdminBookingEmail } = require('../services/email.service');

const BOOKING_SELECT = `SELECT b.*,
  json_build_object('title', s.title, 'provider_name', s.provider_name, 'category', s.category,
    'city', s.city, 'image_url', s.image_url) AS services
  FROM bookings b JOIN services s ON s.id = b.service_id`;

const createBooking = async (req, res) => {
  try {
    const { service_id, event_date, time_slot, notes } = req.body;
    if (!service_id || !event_date || !time_slot) {
      return res.status(400).json({ success: false, message: 'Required booking fields missing' });
    }

    const { rows: services } = await pool.query(
      'SELECT id, price_per_day FROM services WHERE id = $1',
      [service_id]
    );
    if (!services[0]) return res.status(404).json({ success: false, message: 'Service not found' });

    const { rows: conflicts } = await pool.query(
      `SELECT id FROM bookings
       WHERE service_id = $1 AND event_date = $2 AND time_slot = $3 AND status = 'confirmed'`,
      [service_id, event_date, time_slot]
    );
    if (conflicts.length) {
      return res.status(409).json({ success: false, message: 'This time slot is already booked' });
    }

    const { rows } = await pool.query(
      `INSERT INTO bookings (user_id, service_id, event_date, time_slot, total_price, notes, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'pending') RETURNING *`,
      [req.user.id, service_id, event_date, time_slot, services[0].price_per_day, notes || null]
    );
    const { rows: bookingRows } = await pool.query(
      `${BOOKING_SELECT} WHERE b.id = $1`,
      [rows[0].id]
    );
    const booking = bookingRows[0];
    sendAdminBookingEmail(booking, req.user).catch((err) => console.error('SMTP email error:', err));
    return res.status(201).json({ success: true, message: 'Booking created!', booking });
  } catch (err) {
    if (err.code === '23503' || err.code === '22007') {
      return res.status(400).json({ success: false, message: 'Invalid service or event date' });
    }
    console.error('Create booking error:', err);
    return res.status(500).json({ success: false, message: 'Failed to create booking' });
  }
};

const getMyBookings = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `${BOOKING_SELECT} WHERE b.user_id = $1 ORDER BY b.created_at DESC`,
      [req.user.id]
    );
    return res.json({ success: true, bookings: rows });
  } catch (err) {
    console.error('Get bookings error:', err);
    return res.status(500).json({ success: false, message: 'Failed to retrieve bookings' });
  }
};

const updateBooking = async (req, res) => {
  try {
    if (req.body.status !== 'cancelled') {
      return res.status(400).json({ success: false, message: 'Customers can only cancel bookings' });
    }
    const { rows } = await pool.query(
      `UPDATE bookings SET status = 'cancelled'
       WHERE id = $1 AND user_id = $2 AND status = 'pending' RETURNING id`,
      [req.params.id, req.user.id]
    );
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Pending booking not found' });

    const { rows: bookingRows } = await pool.query(`${BOOKING_SELECT} WHERE b.id = $1`, [req.params.id]);
    return res.json({ success: true, booking: bookingRows[0] });
  } catch (err) {
    console.error('Cancel booking error:', err);
    return res.status(500).json({ success: false, message: 'Failed to update booking' });
  }
};

module.exports = { createBooking, getMyBookings, updateBooking };
