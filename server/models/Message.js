const mongoose = require('mongoose');

const MessageSchema = new mongoose.Schema({
    roomId: { type: String, required: true },
    sender: { type: String, required: true },
    content: { type: String, default: '' },
    type: { type: String, default: 'text' },
    fileUrl: { type: String, default: '' },
    fileName: { type: String, default: '' },
    reactions: { type: Map, of: [String], default: {} },
    replyTo: { type: mongoose.Schema.Types.ObjectId, ref: 'Message', default: null },
    replyText: { type: String, default: '' },
    replySender: { type: String, default: '' },
    edited: { type: Boolean, default: false },
    deleted: { type: Boolean, default: false },
    readBy: [{ type: String }],
    pinned: { type: Boolean, default: false },
    pinnedBy: { type: String, default: '' },
    starred: [{ type: String }],
    mentions: [{ type: String }],
    poll: {
        question: { type: String, default: '' },
        options: [{ text: String, votes: [String] }],
    },
    code: { type: String, default: '' },
    language: { type: String, default: '' },
}, { timestamps: true });

module.exports = mongoose.model('Message', MessageSchema);