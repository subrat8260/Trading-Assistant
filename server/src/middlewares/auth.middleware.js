import catchAsync from '../utils/catchAsync.js';
import { verifyAccessToken } from '../utils/token.utils.js';
import userRepository from '../repositories/user.repository.js';
import User from '../models/user.model.js';

let cachedDefaultUser = null;
let pendingUserResolution = null;

/**
 * Resolve or auto-provision the shared default workspace user and cache it in memory
 * so protected endpoints do not incur extra DB roundtrips on every request.
 */
const getDefaultWorkspaceUser = async () => {
  if (cachedDefaultUser) {
    return cachedDefaultUser;
  }

  if (!pendingUserResolution) {
    pendingUserResolution = (async () => {
      let user = await User.findOne().sort({ createdAt: 1 }).lean().exec();
      if (!user) {
        const created = await User.create({
          name: 'Trading Workspace',
          email: 'workspace@qsignal.com',
          password: 'WorkspaceDefaultPassword123!',
        });
        user = created.toObject();
      }
      cachedDefaultUser = {
        _id: user._id,
        name: user.name,
        email: user.email,
      };
      return cachedDefaultUser;
    })().finally(() => {
      pendingUserResolution = null;
    });
  }

  return pendingUserResolution;
};

/**
 * Middleware that attaches the active user (from optional token or default workspace user)
 * without requiring login or signup.
 */
export const protect = catchAsync(async (req, _res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.cookies && req.cookies.accessToken) {
    token = req.cookies.accessToken;
  }

  if (token) {
    try {
      const decoded = verifyAccessToken(token);
      const tokenUser = await userRepository.findById(decoded.id);
      if (tokenUser) {
        req.user = tokenUser;
        return next();
      }
    } catch (_err) {
      // Ignore expired/invalid tokens and fall back to default workspace user
    }
  }

  req.user = await getDefaultWorkspaceUser();
  next();
});

export default protect;
