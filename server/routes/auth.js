const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Room = require('../models/Room');
const Message = require('../models/Message');
const router = express.Router();

const signToken = (id) =>
    jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '7d' });

router.post('/signup', async (req, res) => {
    try {
        const { username, email, password } = req.body;
        const existing = await User.findOne({ email });
        if (existing) return res.status(400).json({ error: 'Email already in use' });
        const hashed = await bcrypt.hash(password, 10);
        const user = await User.create({ username, email, password: hashed });
        res.status(201).json({
            token: signToken(user._id),
            user: { id: user._id, username, email, avatar: '', statusMsg: '', statusEmoji: '💬' }
        });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

router.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        const user = await User.findOne({ email });
        if (!user) return res.status(401).json({ error: 'Invalid credentials' });
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) return res.status(401).json({ error: 'Invalid credentials' });
        await User.findByIdAndUpdate(user._id, { isOnline: true });
        res.json({
            token: signToken(user._id),
            user: { id: user._id, username: user.username, email, avatar: user.avatar, statusMsg: user.statusMsg, statusEmoji: user.statusEmoji }
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/users', async (req, res) => {
    try {
        const users = await User.find({}, 'username email isOnline lastSeen avatar bio statusMsg statusEmoji');
        res.json(users);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.put('/profile', async (req, res) => {
    try {
        const { username, bio, avatar, statusMsg, statusEmoji } = req.body;
        const user = await User.findOneAndUpdate(
            { username },
            { bio, avatar, statusMsg, statusEmoji },
            { new: true }
        );
        res.json({
            user: {
                id: user._id, username: user.username,
                email: user.email, avatar: user.avatar,
                bio: user.bio, statusMsg: user.statusMsg,
                statusEmoji: user.statusEmoji
            }
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/rooms', async (req, res) => {
    try {
        const rooms = await Room.find({});
        res.json(rooms);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/rooms', async (req, res) => {
    try {
        const { name, createdBy } = req.body;
        const existing = await Room.findOne({ name });
        if (existing) return res.status(400).json({ error: 'Room already exists' });
        const room = await Room.create({ name, createdBy });
        res.status(201).json(room);
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

router.get('/stats', async (req, res) => {
    try {
        const rooms = ['general', 'tech', 'random', 'gaming', 'music'];
        const stats = await Promise.all(
            rooms.map(async (room) => {
                const count = await Message.countDocuments({ roomId: room, deleted: false });
                return { room, count };
            })
        );
        const totalMessages = stats.reduce((sum, s) => sum + s.count, 0);
        const totalUsers = await User.countDocuments({});
        const onlineUsers = await User.countDocuments({ isOnline: true });
        res.json({ stats, totalMessages, totalUsers, onlineUsers });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/export', async (req, res) => {
    try {
        const messages = await Message.find({ deleted: false })
            .sort({ createdAt: 1 })
            .select('roomId sender content createdAt type');
        res.json({ messages });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;