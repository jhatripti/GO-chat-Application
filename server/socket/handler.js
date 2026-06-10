const Message = require('../models/Message');
const User = require('../models/User');

module.exports = (io) => {
    io.on('connection', (socket) => {

        socket.on('join-room', async ({ roomId, username }) => {
            socket.join(roomId);
            socket.roomId = roomId;
            socket.username = username;
            await User.findOneAndUpdate({ username }, { isOnline: true });
            const messages = await Message.find({ roomId, deleted: false })
                .sort({ createdAt: 1 }).limit(100);
            socket.emit('message-history', messages);
            socket.to(roomId).emit('user-joined', { message: `${username} joined the room` });
            const onlineUsers = await User.find({ isOnline: true }, 'username avatar statusMsg statusEmoji');
            io.emit('online-users', onlineUsers);
        });

        socket.on('send-message', async ({ roomId, sender, content, type, fileUrl, fileName, replyTo, replyText, replySender, mentions, code, language }) => {
            const message = await Message.create({
                roomId, sender,
                content: content || '',
                type: type || 'text',
                fileUrl: fileUrl || '',
                fileName: fileName || '',
                replyTo: replyTo || null,
                replyText: replyText || '',
                replySender: replySender || '',
                mentions: mentions || [],
                code: code || '',
                language: language || '',
                readBy: [sender]
            });

            const msgData = {
                _id: message._id, roomId, sender,
                content: message.content, type: message.type,
                fileUrl: message.fileUrl, fileName: message.fileName,
                replyText: message.replyText, replySender: message.replySender,
                mentions: message.mentions,
                code: message.code, language: message.language,
                reactions: {}, readBy: [sender], pinned: false, starred: [],
                createdAt: message.createdAt
            };

            io.to(roomId).emit('receive-message', msgData);

            // Send mention notifications
            if (mentions && mentions.length > 0) {
                mentions.forEach(mentionedUser => {
                    io.emit('mention-alert', {
                        from: sender, roomId,
                        message: content?.slice(0, 40) || 'mentioned you'
                    });
                });
            }
        });

        socket.on('create-poll', async ({ roomId, sender, question, options }) => {
            const pollOptions = options.map(opt => ({ text: opt, votes: [] }));
            const message = await Message.create({
                roomId, sender, content: question,
                type: 'poll',
                poll: { question, options: pollOptions },
                readBy: [sender]
            });
            io.to(roomId).emit('receive-message', {
                _id: message._id, roomId, sender,
                content: question, type: 'poll',
                poll: message.poll,
                reactions: {}, readBy: [sender],
                createdAt: message.createdAt
            });
        });

        socket.on('vote-poll', async ({ messageId, optionIndex, username, roomId }) => {
            const message = await Message.findById(messageId);
            if (!message || message.type !== 'poll') return;
            message.poll.options.forEach((opt, i) => {
                opt.votes = opt.votes.filter(v => v !== username);
            });
            if (!message.poll.options[optionIndex].votes.includes(username)) {
                message.poll.options[optionIndex].votes.push(username);
            }
            await message.save();
            io.to(roomId).emit('poll-update', { messageId, poll: message.poll });
        });

        socket.on('update-status', async ({ username, statusMsg, statusEmoji }) => {
            await User.findOneAndUpdate({ username }, { statusMsg, statusEmoji });
            const onlineUsers = await User.find({ isOnline: true }, 'username avatar statusMsg statusEmoji');
            io.emit('online-users', onlineUsers);
        });

        socket.on('edit-message', async ({ messageId, content, roomId }) => {
            await Message.findByIdAndUpdate(messageId, { content, edited: true });
            io.to(roomId).emit('message-edited', { messageId, content });
        });

        socket.on('delete-message', async ({ messageId, roomId }) => {
            await Message.findByIdAndUpdate(messageId, { deleted: true });
            io.to(roomId).emit('message-deleted', { messageId });
        });

        socket.on('pin-message', async ({ messageId, roomId, username }) => {
            const message = await Message.findByIdAndUpdate(
                messageId, { pinned: true, pinnedBy: username }, { new: true }
            );
            io.to(roomId).emit('message-pinned', {
                messageId, content: message.content,
                sender: message.sender, pinnedBy: username
            });
        });

        socket.on('star-message', async ({ messageId, username, roomId }) => {
            const message = await Message.findById(messageId);
            if (!message) return;
            const starred = message.starred || [];
            message.starred = starred.includes(username)
                ? starred.filter(u => u !== username)
                : [...starred, username];
            await message.save();
            socket.emit('star-update', { messageId, starred: message.starred });
        });

        socket.on('add-reaction', async ({ messageId, emoji, username, roomId }) => {
            const message = await Message.findById(messageId);
            if (!message) return;
            const reactions = message.reactions || new Map();
            const users = reactions.get(emoji) || [];
            reactions.set(emoji, users.includes(username)
                ? users.filter(u => u !== username)
                : [...users, username]);
            message.reactions = reactions;
            await message.save();
            io.to(roomId).emit('reaction-update', {
                messageId, reactions: Object.fromEntries(message.reactions)
            });
        });

        socket.on('typing', ({ roomId, username }) => {
            socket.to(roomId).emit('user-typing', { username });
        });

        socket.on('stop-typing', ({ roomId }) => {
            socket.to(roomId).emit('user-stop-typing');
        });

        socket.on('disconnect', async () => {
            if (socket.username) {
                await User.findOneAndUpdate(
                    { username: socket.username },
                    { isOnline: false, lastSeen: new Date() }
                );
                const onlineUsers = await User.find({ isOnline: true }, 'username avatar statusMsg statusEmoji');
                io.emit('online-users', onlineUsers);
                if (socket.roomId) {
                    socket.to(socket.roomId).emit('user-left', {
                        message: `${socket.username} left the room`
                    });
                }
            }
        });
    });
};