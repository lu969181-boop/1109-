// 网站收藏管理器主脚本
class BookmarkManager {
    constructor() {
        this.db = null;
        this.currentPage = 1;
        this.itemsPerPage = 10;
        this.totalItems = 0;
        this.currentSearch = '';
        this.isEditing = false;
        this.editingId = null;
        
        this.init();
    }

    // 初始化应用
    async init() {
        await this.initDatabase();
        this.bindEvents();
        await this.loadBookmarks();
    }

    // 初始化IndexedDB数据库
    initDatabase() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open('BookmarkManager', 1);
            
            request.onerror = () => {
                this.showToast('数据库打开失败', 'error');
                reject(request.error);
            };
            
            request.onsuccess = () => {
                this.db = request.result;
                resolve();
            };
            
            request.onupgradeneeded = (event) => {
                const db = event.target.result;
                
                // 创建书签存储对象
                if (!db.objectStoreNames.contains('bookmarks')) {
                    const store = db.createObjectStore('bookmarks', { 
                        keyPath: 'id', 
                        autoIncrement: true 
                    });
                    
                    // 创建索引以便搜索
                    store.createIndex('name', 'name', { unique: false });
                    store.createIndex('url', 'url', { unique: false });
                    store.createIndex('tags', 'tags', { unique: false });
                    store.createIndex('createdDate', 'createdDate', { unique: false });
                }
            };
        });
    }

    // 绑定事件监听器
    bindEvents() {
        // 搜索功能
        document.getElementById('searchBtn').addEventListener('click', () => {
            this.performSearch();
        });
        
        document.getElementById('searchInput').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.performSearch();
            }
        });

        // 添加网址按钮
        document.getElementById('addBtn').addEventListener('click', () => {
            this.showAddModal();
        });

        // 导出功能
        document.getElementById('exportBtn').addEventListener('click', () => {
            this.exportToExcel();
        });

        // 模态框事件
        document.getElementById('modalClose').addEventListener('click', () => {
            this.hideModal();
        });
        
        document.getElementById('cancelBtn').addEventListener('click', () => {
            this.hideModal();
        });

        // 表单提交
        document.getElementById('bookmarkForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.saveBookmark();
        });

        // 确认删除模态框
        document.getElementById('confirmModalClose').addEventListener('click', () => {
            this.hideConfirmModal();
        });
        
        document.getElementById('confirmCancelBtn').addEventListener('click', () => {
            this.hideConfirmModal();
        });
        
        document.getElementById('confirmDeleteBtn').addEventListener('click', () => {
            this.confirmDelete();
        });

        // 点击模态框外部关闭
        document.getElementById('modal').addEventListener('click', (e) => {
            if (e.target.id === 'modal') {
                this.hideModal();
            }
        });
        
        document.getElementById('confirmModal').addEventListener('click', (e) => {
            if (e.target.id === 'confirmModal') {
                this.hideConfirmModal();
            }
        });
    }

    // 执行搜索
    async performSearch() {
        this.currentSearch = document.getElementById('searchInput').value.trim();
        this.currentPage = 1;
        await this.loadBookmarks();
    }

    // 清空搜索
    async clearSearch() {
        document.getElementById('searchInput').value = '';
        this.currentSearch = '';
        this.currentPage = 1;
        await this.loadBookmarks();
    }

    // 加载书签列表
    async loadBookmarks() {
        this.showLoading(true);
        
        try {
            const bookmarks = await this.getBookmarks();
            this.renderBookmarks(bookmarks);
            this.renderPagination();
        } catch (error) {
            this.showToast('加载书签失败', 'error');
            console.error('Error loading bookmarks:', error);
        } finally {
            this.showLoading(false);
        }
    }

    // 从数据库获取书签
    getBookmarks() {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['bookmarks'], 'readonly');
            const store = transaction.objectStore('bookmarks');
            const request = store.getAll();
            
            request.onsuccess = () => {
                let bookmarks = request.result;
                
                // 搜索过滤
                if (this.currentSearch) {
                    const searchTerm = this.currentSearch.toLowerCase();
                    bookmarks = bookmarks.filter(bookmark => 
                        bookmark.name.toLowerCase().includes(searchTerm) ||
                        bookmark.url.toLowerCase().includes(searchTerm) ||
                        bookmark.tags.toLowerCase().includes(searchTerm)
                    );
                }
                
                // 按创建日期排序（最新的在前）
                bookmarks.sort((a, b) => new Date(b.createdDate) - new Date(a.createdDate));
                
                this.totalItems = bookmarks.length;
                
                // 分页
                const startIndex = (this.currentPage - 1) * this.itemsPerPage;
                const endIndex = startIndex + this.itemsPerPage;
                const paginatedBookmarks = bookmarks.slice(startIndex, endIndex);
                
                resolve(paginatedBookmarks);
            };
            
            request.onerror = () => {
                reject(request.error);
            };
        });
    }

    // 渲染书签列表
    renderBookmarks(bookmarks) {
        const container = document.getElementById('bookmarksList');
        const emptyState = document.getElementById('emptyState');
        
        if (bookmarks.length === 0) {
            container.innerHTML = '';
            emptyState.style.display = 'block';
            return;
        }
        
        emptyState.style.display = 'none';
        
        container.innerHTML = bookmarks.map(bookmark => {
            const tags = bookmark.tags ? bookmark.tags.split(',').map(tag => tag.trim()).filter(tag => tag) : [];
            const favicon = this.getFavicon(bookmark.url);
            const domain = this.getDomain(bookmark.url);
            
            return `
                <div class="bookmark-item" data-id="${bookmark.id}">
                    <div class="bookmark-favicon">
                        ${bookmark.name.charAt(0).toUpperCase()}
                    </div>
                    <div class="bookmark-content">
                        <a href="${bookmark.url}" 
                           target="_blank" 
                           class="bookmark-title" 
                           title="点击打开 ${bookmark.name}">
                            ${this.escapeHtml(bookmark.name)}
                        </a>
                        <div class="bookmark-url" title="${bookmark.url}">
                            ${this.escapeHtml(this.truncateUrl(bookmark.url))}
                        </div>
                        <div class="bookmark-meta">
                            <div class="bookmark-tags">
                                ${tags.map(tag => `<span class="tag">${this.escapeHtml(tag)}</span>`).join('')}
                            </div>
                            <div class="bookmark-date">
                                ${this.formatDate(bookmark.createdDate)}
                            </div>
                        </div>
                    </div>
                    <div class="bookmark-actions">
                        <button class="action-btn edit-btn" 
                                onclick="bookmarkManager.editBookmark(${bookmark.id})"
                                title="编辑">
                            ✏️
                        </button>
                        <button class="action-btn delete-btn" 
                                onclick="bookmarkManager.deleteBookmark(${bookmark.id})"
                                title="删除">
                            🗑️
                        </button>
                    </div>
                </div>
            `;
        }).join('');
    }

    // 渲染分页控件
    renderPagination() {
        const pagination = document.getElementById('pagination');
        
        if (this.totalItems <= this.itemsPerPage) {
            pagination.style.display = 'none';
            return;
        }
        
        pagination.style.display = 'flex';
        
        const totalPages = Math.ceil(this.totalItems / this.itemsPerPage);
        const startItem = (this.currentPage - 1) * this.itemsPerPage + 1;
        const endItem = Math.min(this.currentPage * this.itemsPerPage, this.totalItems);
        
        let paginationHtml = '';
        
        // 上一页按钮
        paginationHtml += `
            <button class="pagination-btn" 
                    onclick="bookmarkManager.goToPage(${this.currentPage - 1})"
                    ${this.currentPage <= 1 ? 'disabled' : ''}>
                ‹
            </button>
        `;
        
        // 页码按钮
        const startPage = Math.max(1, this.currentPage - 2);
        const endPage = Math.min(totalPages, this.currentPage + 2);
        
        if (startPage > 1) {
            paginationHtml += `<button class="pagination-btn" onclick="bookmarkManager.goToPage(1)">1</button>`;
            if (startPage > 2) {
                paginationHtml += `<span class="pagination-ellipsis">...</span>`;
            }
        }
        
        for (let i = startPage; i <= endPage; i++) {
            paginationHtml += `
                <button class="pagination-btn ${i === this.currentPage ? 'active' : ''}" 
                        onclick="bookmarkManager.goToPage(${i})">
                    ${i}
                </button>
            `;
        }
        
        if (endPage < totalPages) {
            if (endPage < totalPages - 1) {
                paginationHtml += `<span class="pagination-ellipsis">...</span>`;
            }
            paginationHtml += `<button class="pagination-btn" onclick="bookmarkManager.goToPage(${totalPages})">${totalPages}</button>`;
        }
        
        // 下一页按钮
        paginationHtml += `
            <button class="pagination-btn" 
                    onclick="bookmarkManager.goToPage(${this.currentPage + 1})"
                    ${this.currentPage >= totalPages ? 'disabled' : ''}>
                ›
            </button>
        `;
        
        // 页面信息
        const pageInfo = `
            <div class="pagination-info">
                显示 ${startItem}-${endItem} 条，共 ${this.totalItems} 条
            </div>
        `;
        
        pagination.innerHTML = paginationHtml + pageInfo;
    }

    // 跳转到指定页面
    async goToPage(page) {
        const totalPages = Math.ceil(this.totalItems / this.itemsPerPage);
        
        if (page < 1 || page > totalPages || page === this.currentPage) {
            return;
        }
        
        this.currentPage = page;
        await this.loadBookmarks();
    }

    // 显示添加模态框
    showAddModal() {
        this.isEditing = false;
        this.editingId = null;
        
        document.getElementById('modalTitle').textContent = '添加网址';
        document.getElementById('bookmarkId').value = '';
        document.getElementById('websiteName').value = '';
        document.getElementById('websiteUrl').value = '';
        document.getElementById('tags').value = '';
        document.getElementById('dateGroup').style.display = 'none';
        
        document.getElementById('modal').classList.add('active');
        document.getElementById('websiteName').focus();
    }

    // 编辑书签
    async editBookmark(id) {
        try {
            const bookmark = await this.getBookmarkById(id);
            
            if (!bookmark) {
                this.showToast('书签不存在', 'error');
                return;
            }
            
            this.isEditing = true;
            this.editingId = id;
            
            document.getElementById('modalTitle').textContent = '编辑网址';
            document.getElementById('bookmarkId').value = bookmark.id;
            document.getElementById('websiteName').value = bookmark.name;
            document.getElementById('websiteUrl').value = bookmark.url;
            document.getElementById('tags').value = bookmark.tags;
            document.getElementById('createdDate').value = this.formatDate(bookmark.createdDate);
            document.getElementById('dateGroup').style.display = 'block';
            
            document.getElementById('modal').classList.add('active');
            document.getElementById('websiteName').focus();
        } catch (error) {
            this.showToast('加载书签信息失败', 'error');
            console.error('Error loading bookmark:', error);
        }
    }

    // 根据ID获取书签
    getBookmarkById(id) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['bookmarks'], 'readonly');
            const store = transaction.objectStore('bookmarks');
            const request = store.get(id);
            
            request.onsuccess = () => {
                resolve(request.result);
            };
            
            request.onerror = () => {
                reject(request.error);
            };
        });
    }

    // 保存书签
    async saveBookmark() {
        const name = document.getElementById('websiteName').value.trim();
        const url = document.getElementById('websiteUrl').value.trim();
        const tags = document.getElementById('tags').value.trim();
        
        if (!name || !url) {
            this.showToast('请填写网站名称和网址', 'warning');
            return;
        }
        
        if (!this.isValidUrl(url)) {
            this.showToast('请输入有效的网址', 'warning');
            return;
        }
        
        try {
            const bookmark = {
                name,
                url,
                tags,
                createdDate: this.isEditing ? document.getElementById('createdDate').value : this.getCurrentDateTime()
            };
            
            if (this.isEditing) {
                bookmark.id = this.editingId;
                await this.updateBookmark(bookmark);
                this.showToast('书签更新成功');
            } else {
                await this.addBookmark(bookmark);
                this.showToast('书签添加成功');
            }
            
            this.hideModal();
            await this.loadBookmarks();
        } catch (error) {
            this.showToast('保存失败', 'error');
            console.error('Error saving bookmark:', error);
        }
    }

    // 添加书签到数据库
    addBookmark(bookmark) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['bookmarks'], 'readwrite');
            const store = transaction.objectStore('bookmarks');
            const request = store.add(bookmark);
            
            request.onsuccess = () => {
                resolve(request.result);
            };
            
            request.onerror = () => {
                reject(request.error);
            };
        });
    }

    // 更新书签
    updateBookmark(bookmark) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['bookmarks'], 'readwrite');
            const store = transaction.objectStore('bookmarks');
            const request = store.put(bookmark);
            
            request.onsuccess = () => {
                resolve(request.result);
            };
            
            request.onerror = () => {
                reject(request.error);
            };
        });
    }

    // 删除书签
    deleteBookmark(id) {
        this.deletingId = id;
        document.getElementById('confirmModal').classList.add('active');
    }

    // 确认删除
    async confirmDelete() {
        try {
            await this.removeBookmark(this.deletingId);
            this.showToast('书签删除成功');
            this.hideConfirmModal();
            await this.loadBookmarks();
        } catch (error) {
            this.showToast('删除失败', 'error');
            console.error('Error deleting bookmark:', error);
        }
    }

    // 从数据库删除书签
    removeBookmark(id) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['bookmarks'], 'readwrite');
            const store = transaction.objectStore('bookmarks');
            const request = store.delete(id);
            
            request.onsuccess = () => {
                resolve();
            };
            
            request.onerror = () => {
                reject(request.error);
            };
        });
    }

    // 导出到Excel
    async exportToExcel() {
        try {
            this.showLoading(true);
            
            const transaction = this.db.transaction(['bookmarks'], 'readonly');
            const store = transaction.objectStore('bookmarks');
            const request = store.getAll();
            
            request.onsuccess = () => {
                const bookmarks = request.result;
                
                if (bookmarks.length === 0) {
                    this.showToast('没有数据可导出', 'warning');
                    this.showLoading(false);
                    return;
                }
                
                // 准备数据
                const data = bookmarks.map(bookmark => ({
                    'ID': bookmark.id,
                    '网站名称': bookmark.name,
                    '网址': bookmark.url,
                    '分类标签': bookmark.tags,
                    '创建日期': bookmark.createdDate
                }));
                
                // 创建CSV内容
                const headers = ['ID', '网站名称', '网址', '分类标签', '创建日期'];
                const csvContent = [
                    headers.join(','),
                    ...data.map(row => headers.map(header => `"${(row[header] || '').toString().replace(/"/g, '""')}"`).join(','))
                ].join('\n');
                
                // 下载文件
                const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
                const link = document.createElement('a');
                const url = URL.createObjectURL(blob);
                
                link.setAttribute('href', url);
                link.setAttribute('download', `网站收藏_${this.getCurrentDate()}.csv`);
                link.style.visibility = 'hidden';
                
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                
                this.showToast(`成功导出 ${bookmarks.length} 条记录`);
                this.showLoading(false);
            };
            
            request.onerror = () => {
                this.showToast('导出失败', 'error');
                this.showLoading(false);
            };
        } catch (error) {
            this.showToast('导出失败', 'error');
            console.error('Error exporting data:', error);
            this.showLoading(false);
        }
    }

    // 隐藏模态框
    hideModal() {
        document.getElementById('modal').classList.remove('active');
    }

    // 隐藏确认删除模态框
    hideConfirmModal() {
        document.getElementById('confirmModal').classList.remove('active');
    }

    // 显示/隐藏加载状态
    showLoading(show) {
        const loading = document.getElementById('loading');
        loading.style.display = show ? 'flex' : 'none';
    }

    // 显示提示消息
    showToast(message, type = 'success') {
        const toast = document.getElementById('toast');
        const toastMessage = document.getElementById('toastMessage');
        
        toastMessage.textContent = message;
        toast.className = `toast ${type}`;
        toast.classList.add('show');
        
        setTimeout(() => {
            toast.classList.remove('show');
        }, 3000);
    }

    // 工具函数

    // 验证URL格式
    isValidUrl(string) {
        try {
            new URL(string);
            return true;
        } catch (_) {
            return false;
        }
    }

    // 获取当前日期时间
    getCurrentDateTime() {
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        const hours = String(now.getHours()).padStart(2, '0');
        const minutes = String(now.getMinutes()).padStart(2, '0');
        
        return `${year}-${month}-${day} ${hours}:${minutes}`;
    }

    // 获取当前日期
    getCurrentDate() {
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        
        return `${year}-${month}-${day}`;
    }

    // 格式化日期显示
    formatDate(dateStr) {
        const date = new Date(dateStr);
        
        if (isNaN(date.getTime())) {
            return dateStr;
        }
        
        const now = new Date();
        const diffTime = now - date;
        const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
        
        if (diffDays === 0) {
            const hours = Math.floor(diffTime / (1000 * 60 * 60));
            if (hours === 0) {
                const minutes = Math.floor(diffTime / (1000 * 60));
                return minutes <= 0 ? '刚刚' : `${minutes}分钟前`;
            }
            return `${hours}小时前`;
        } else if (diffDays === 1) {
            return '昨天';
        } else if (diffDays < 7) {
            return `${diffDays}天前`;
        } else {
            return dateStr;
        }
    }

    // 获取域名
    getDomain(url) {
        try {
            return new URL(url).hostname;
        } catch (e) {
            return url;
        }
    }

    // 获取网站图标
    getFavicon(url) {
        try {
            const domain = new URL(url).origin;
            return `${domain}/favicon.ico`;
        } catch (e) {
            return '';
        }
    }

    // 截断URL显示
    truncateUrl(url) {
        if (url.length <= 60) {
            return url;
        }
        return url.substring(0, 57) + '...';
    }

    // HTML转义
    escapeHtml(text) {
        const map = {
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        };
        return text.replace(/[&<>"']/g, m => map[m]);
    }
}

// 初始化应用
let bookmarkManager;

document.addEventListener('DOMContentLoaded', () => {
    bookmarkManager = new BookmarkManager();
});

// 添加一些示例数据（仅在开发环境）
async function addSampleData() {
    if (!bookmarkManager || !bookmarkManager.db) {
        console.log('等待数据库初始化...');
        return;
    }

    const sampleBookmarks = [
        {
            name: 'GitHub',
            url: 'https://github.com',
            tags: '开发, 代码托管, 技术',
            createdDate: '2024-01-15 10:30'
        },
        {
            name: '百度',
            url: 'https://www.baidu.com',
            tags: '搜索, 工具',
            createdDate: '2024-01-16 14:20'
        },
        {
            name: 'MDN Web Docs',
            url: 'https://developer.mozilla.org',
            tags: '学习, 文档, 前端, 技术',
            createdDate: '2024-01-17 09:45'
        },
        {
            name: 'Stack Overflow',
            url: 'https://stackoverflow.com',
            tags: '技术, 问答, 开发',
            createdDate: '2024-01-18 16:15'
        },
        {
            name: 'Vue.js',
            url: 'https://vuejs.org',
            tags: '前端, 框架, 学习',
            createdDate: '2024-01-19 11:30'
        }
    ];

    for (const bookmark of sampleBookmarks) {
        try {
            await bookmarkManager.addBookmark(bookmark);
        } catch (error) {
            // 忽略重复添加的错误
            console.log('示例数据可能已存在:', bookmark.name);
        }
    }

    await bookmarkManager.loadBookmarks();
    console.log('示例数据添加完成');
}

// 在控制台可以调用此函数添加示例数据
// addSampleData();