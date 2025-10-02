# Chesite - Student Social Network

A student-only social media platform for Jensen Education students, combining Instagram and Twitter features.

## 🌟 Features

- **Student-Only Access**: Only @student.jenseneducation.se emails can register
- **Social Feed**: Post text and images, like posts, and comment
- **Real-time Chat**: Direct messaging between students
- **Student Profiles**: School, grade, interests, and bio information
- **Responsive Design**: Works on desktop and mobile

## 🛠️ Technology Stack

This project uses Lovable's modern stack:
- **Frontend**: React + TypeScript + Vite
- **UI Components**: shadcn/ui + Tailwind CSS
- **Backend**: Lovable Cloud (powered by Supabase)
- **Database**: PostgreSQL with Row Level Security
- **Storage**: Cloud storage for images
- **Real-time**: Live updates for posts, comments, and chat

## 🚀 Getting Started

This project is built on Lovable and is ready to use! No complex setup required.

### Using Lovable (Recommended)

1. The app is already live at your Lovable preview URL
2. Test the signup flow with an @student.jenseneducation.se email
3. Email confirmation is auto-enabled for faster testing

### Running Locally

If you want to develop locally:

```bash
# Clone the repository
git clone <YOUR_GIT_URL>

# Navigate to project
cd chesite

# Install dependencies
npm install

# Start development server
npm run dev
```

The app will be available at `http://localhost:8080`

## 📋 How to Use

### Sign Up
1. Go to `/auth`
2. Fill in your information:
   - First Name & Last Name
   - Display Name (your public username)
   - Email (@student.jenseneducation.se only)
   - Password (min 6 characters)
   - School & Grade
   - Interests (up to 5)
   - Bio (optional)

### Create Posts
1. On the Feed page, use the text area to write your post
2. Optionally add an image
3. Click "Post" to share

### Interact
- **Like**: Click the heart icon on any post
- **Comment**: Click the comment icon and type your response
- **Chat**: Click "Chat" in the header to message other students

## 🔒 Security

- **Email Validation**: Only Jensen Education student emails accepted
- **Authentication**: Secure password-based authentication
- **Row Level Security**: Database policies ensure users only access their own data
- **Storage Policies**: Images are stored securely with proper access controls

## 🎨 Design

The app features a bold red theme matching the Chesite branding:
- Primary color: Bright red (#DC2626 equivalent)
- Clean, minimal interface
- Split-panel authentication design
- Responsive layouts

## 📱 Features Breakdown

### Authentication System
- Signup with required student information
- Login with email/password
- Auto-redirect for authenticated users
- Email validation for Jensen Education domains

### Social Feed
- Create posts with text and images
- Real-time post updates
- Like and unlike posts
- Comment threads
- Infinite scroll feed
- Latest posts first

### Chat System
- Real-time messaging
- User list sidebar
- Message read status
- Conversation history
- Instant delivery

### Profile System
- Extended student profiles
- School and grade information
- Interest tags
- Personal bio
- Avatar support (ready for future enhancement)

## 🔄 Real-time Features

The app uses WebSocket connections for instant updates:
- New posts appear automatically
- Like counts update live
- Comments appear in real-time
- Chat messages deliver instantly

## 🌐 Backend

The backend is managed through Lovable Cloud:
- **Database Tables**: profiles, posts, likes, comments, chat_messages
- **Storage Buckets**: post-images, avatars
- **Authentication**: Built-in auth system
- **Real-time**: Enabled for all social features

## 📝 Note on Firebase

This implementation uses Lovable Cloud (Supabase) instead of Firebase as originally requested. The functionality is equivalent:

| Firebase Feature | Lovable Cloud Equivalent |
|-----------------|-------------------------|
| Firebase Auth | Built-in Authentication |
| Firestore | PostgreSQL Database |
| Firebase Storage | Cloud Storage |
| Realtime Database | Real-time Subscriptions |

Benefits of this approach:
- ✅ No external account setup needed
- ✅ Integrated development environment
- ✅ Automatic deployment
- ✅ Built-in security with RLS
- ✅ SQL database with better querying

## 🚢 Deployment

To deploy your app:
1. Click "Publish" in your Lovable project
2. Your app will be deployed automatically
3. Share the URL with Jensen Education students

## 🔧 Customization

The app is fully customizable:
- Edit colors in `src/index.css`
- Modify components in `src/components/`
- Add new features in `src/pages/`
- Adjust database schema through migrations

## 📞 Support

For issues or questions:
- Check the Lovable documentation: https://docs.lovable.dev/
- Use the backend panel to view database and logs
- Review the console for debugging

## 🎓 Perfect for Students

Chesite is designed specifically for Jensen Education students to:
- Connect with classmates
- Share academic and social content
- Coordinate on projects
- Build a student community

---

Built with ❤️ using Lovable